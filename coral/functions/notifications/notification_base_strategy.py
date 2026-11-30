from arches.app.models import models
from arches.app.models.resource import Resource
from querysets_shim.adapter import admin
from coral.utils.reference_values import reference_label
import logging
from django.contrib.auth.models import User


def group_member_ids(group_ids):
    """{group id: member resource ids}, read from the members node alone rather than whole resources."""
    from querysets_shim.models import Group
    from querysets_shim.values import EMPTY, values_by_resource, related_resource_ids

    group_ids = [str(id) for id in group_ids]
    groups = values_by_resource(Group, group_ids, ["members"])
    return {
        id: [member for tile in groups.get(id, EMPTY).all("members") for member in related_resource_ids(tile)]
        for id in group_ids
        if id in groups
    }


class NotificationStrategy():
    def __init__(self, tile, request, user, config):
        self.request = request
        self.tile = tile
        self.resource_instance_id = str(tile.resourceinstance.resourceinstanceid)
        self.user = user
        self.config = config
        self.name = self.get_resource_name(self.config.get('remove_prefix', None), self.config.get('remove_suffix', None))
        self.notification = self.create_notification()

    def send_notification(self):
        check_prefix = self.config.get('check_prefix', None)

        if check_prefix and not self.name.startswith(check_prefix):
            return
        
        self._delete_existing_notification()
                                
        self.notify_groups()

    def get_resource_name(self, remove_prefix=None, remove_suffix=None):
        name = Resource.objects.get(pk=self.resource_instance_id).displayname()

        if name and remove_prefix:
            name = name.removeprefix(remove_prefix).strip()
        if name and remove_suffix:
            name = name.removesuffix(remove_suffix).strip()
        return  name
    
    def create_notification(self):
        message_template = self.config.get('message', None)
        message = message_template.format(name=self.name) if message_template else None

        notification = models.Notification(
                    message = message,
                    context = {
                        "resource_instance_id": self.resource_instance_id,
                        "resource_id": self.name,
                        "response_slug": self.config.get('response_slug', None)
                    },
                    notiftype_id = self.config.get('notiftype_id', None)
                )
        
        if self.config.get('email', None):
            link = self._build_url()
            email_params = {
                "greeting": self.config.get('message', None),
                "email": "", 
                "salutation": "Hi",
                "username": "", 
                "link": link,
                "button_text": "Open Arches"
            }
            notification.context.update(email_params)
                        
        notification.save()
        return notification
    
    def notify_groups(self):
        from querysets_shim.models import Person
        from querysets_shim.values import values_by_resource

        group_ids = [str(id) for id in self.config.get('groups_to_notify', None) or []]
        with admin():
            members = group_member_ids(group_ids)
            member_ids = list(dict.fromkeys(id for ids in members.values() for id in ids))
            accounts = values_by_resource(Person, member_ids, ["user_account"])
        for group_id in group_ids:
            # A configured group may not exist (a fresh database, or a deleted group); skip it
            # rather than failing the whole tile save.
            if not members.get(group_id):
                logging.warning(f"Notify: group {group_id} not found or has no members; skipping")

        sender = str(self.user.id) if self.user else None
        user_ids = {
            accounts[id].get("user_account")
            for id in member_ids
            if id != sender and id in accounts and accounts[id].get("user_account")
        }
        for user in User.objects.filter(pk__in=user_ids):
            self.notify_user(user)

    def notify_user(self, user):
        if 'email' in self.notification.context:
            self.update_email_details(user)
        user_x_notification = models.UserXNotification(
            notif = self.notification,
            recipient = user
        )
        user_x_notification.save()

    def update_email_details(self, user):
        self.notification.context['username'] = user.username
        self.notification.context['email'] = user.email
    
    def _build_url(self):
        if self.request is None:
            return "/index.htm"
        return self.request.build_absolute_uri(f"/index.htm")
    
    def get_reference_label(self, value):
        """Display label for a controlled-list tile value.

        Replaces the pre-v8 domain-value lookup: a reference tile carries its own labels,
        so this needs neither the node id nor a query.
        """
        return reference_label(value)

    def _delete_existing_notification(self):
        existing_notification = models.Notification.objects.filter(
            context__resource_instance_id=self.resource_instance_id
        ).exclude(pk=self.notification.pk).first()

        if existing_notification:
            existing_notification.delete()
            logging.info("Deleted Existing Notification")
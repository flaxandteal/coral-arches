from datetime import datetime, timezone
from dateutil import parser

PLANNING_GROUP = '74afc49c-3c68-4f6c-839a-9bc5af76596b'
HM_GROUP = '29a43158-5f50-495f-869c-f651adf3ea42'
HB_GROUP = 'f240895c-edae-4b18-9c3b-875b0bf5b235'
HM_MANAGER = '905c40e1-430b-4ced-94b8-0cbdab04bc33'
HB_MANAGER = '9a88b67b-cb12-4137-a100-01a977335298'

EXCAVATION_ADMIN_GROUP = "4fbe3955-ccd3-4c5b-927e-71672c61f298"
EXCAVATION_USER_GROUP = "801c124e-acb8-484d-890b-212545e44293"
EXCAVATION_CUR_D = "751d8543-8e5e-4317-bcb8-700f1b421a90"
EXCAVATION_CUR_E = "214900b1-1359-404d-bba0-7dbd5f8486ef"


def format_date(value):
    """A card date as dd-mm-YYYY, or None when there is none or it does not parse."""
    if not value:
        return None
    try:
        return parser.parse(str(value)).strftime("%d-%m-%Y")
    except (ValueError, OverflowError):
        return None


class Utilities():
    def get_response_slug(self, groupId):
        if groupId in [HM_GROUP, HM_MANAGER]:
            return "hm-planning-consultation-response-workflow"
        elif groupId in [HB_GROUP, HB_MANAGER]:
            return "hb-planning-consultation-response-workflow"
        elif groupId in [PLANNING_GROUP]:
            return "assign-consultation-workflow"
        elif groupId in [EXCAVATION_ADMIN_GROUP, EXCAVATION_USER_GROUP, EXCAVATION_CUR_D, EXCAVATION_CUR_E]:
            return "licensing-workflow"

    def create_deadline_message(self, date):
        message = None
        date_now = datetime.now(timezone.utc)
        difference = (date.date() - date_now.date()).days

        if difference < 0:
            message = "Overdue"
        elif difference == 0:
            message = "Due Today"
        elif difference <= 3:
            day_word = "day" if difference == 1 else "days"
            message = f"{difference} {day_word} until due"

        return message

    def _parse_date(self, date_str):
        if isinstance(date_str, datetime):
            return date_str
        date_formats = ['%Y-%m-%d', '%d-%m-%Y', '%Y-%m-%d %H:%M:%S.%f',
                        '%Y-%m-%dT%H:%M:%S.%f%z']
        if not date_str:
            return datetime.min
        try:
            return datetime.fromisoformat(date_str).replace(tzinfo=None)
        except ValueError:
            pass
        for date_format in date_formats:
            try:
                date = datetime.strptime(date_str, date_format)
                date = date.replace(tzinfo = None)
                return date
            except ValueError as e:
                print(e)
                continue
        return datetime.min

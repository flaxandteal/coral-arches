import _ from 'underscore';
import ko from 'knockout';
import koMapping from 'knockout-mapping';
import uuid from 'uuid';
import arches from 'arches';
import CardComponentViewModel from 'viewmodels/card-component';
import componentTemplate from 'templates/views/components/cards/default.htm';

function viewModel(params) {

const LICENCE_TIMESPAN_NODEGROUP_ID = "1887f678-c42d-11ee-bc4b-0242ac180006"
const ISSUE_DATE_NODE = "1887faf6-c42d-11ee-bc4b-0242ac180006"
const VALID_UNTIL_NODE = "1887fc86-c42d-11ee-bc4b-0242ac180006"

const LICENCE_NUMBER_NODEGROUP = "6de3741e-c502-11ee-86cf-0242ac180006"
const LICENCE_NUMBER_VALUE_NODE = "9a9e198c-c502-11ee-af34-0242ac180006"

CardComponentViewModel.apply(this, [params]);

  // null until the lookup returns: loading the saved Issue Date must not recalculate a granted licence's Valid Until.
  this.hasLicenceNumber = ko.observable(null)

  if (this.tile.data[ISSUE_DATE_NODE] && ko.isObservable(this.tile.data[ISSUE_DATE_NODE])) {
    this.tile.data[ISSUE_DATE_NODE].subscribe(issueDate => {
      if (this.hasLicenceNumber() !== false) return
      const validUntilDate = this.addSixMonths(issueDate)
      this.tile.data[VALID_UNTIL_NODE](validUntilDate)
    })
  }

  this.fetchTileData = async (resourceId, nodeId) => {
    const tilesResponse = await window.fetch(
      arches.urls.resource_tiles.replace('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', resourceId) +
        (nodeId ? `?nodeid=${nodeId}` : '')
    );

    const data = await tilesResponse.json();
    return data.tiles;
  };

  this.fetchLicenceNumberTile = async () => {
    const tiles = await this.fetchTileData(this.tile.resourceinstance_id, LICENCE_NUMBER_NODEGROUP);

    if (tiles.length === 1){
      return tiles[0];
    }
  };

  this.checkForLicenceNumberValue = async () => {
    const licenceNumberTile = await this.fetchLicenceNumberTile()

    if (!licenceNumberTile) {
      return false
    }
    if (licenceNumberTile.data[LICENCE_NUMBER_VALUE_NODE]) {
      return true;
    }
    return false
  }

  this.checkForLicenceNumberValue().then(result => {
    this.hasLicenceNumber(result)
    console.log(result)
  })

  // The day before the same date six months on; where that date doesn't exist
  // (31 Aug -> 31 Feb), the target month's last day.
  this.addSixMonths = (dateString) => {
    if (!dateString) return null;
    const date = new Date(dateString);
    if (isNaN(date)) return null;

    const issueDay = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + 6);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(issueDay > lastDay ? lastDay : issueDay - 1);

    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  this.getLatestTile = async () => {
    try {
      const tiles = await this.fetchTileData(this.tile.resourceinstance_id, params.nodegroupid);

      if (!tiles?.length) return;

      const tile = tiles[0];

      if (!tile) return;

      Object.keys(tile.data).forEach((nodeId) => {
        this.setValue(tile.data[nodeId], nodeId);
      });

      this.tile.tileid = tile.tileid;

      // Reset dirty state
      this.tile._tileData(koMapping.toJSON(this.tile.data));
    } catch (err) {
      console.error('failed fetching tile: ', err);
    }
  };

  this.setValue = (value, nodeId) => {
    if (ko.isObservable(this.tile.data[nodeId])) {
      this.tile.data[nodeId](value);
    } else {
      this.tile.data[nodeId] = ko.observable();
      this.tile.data[nodeId](value);
    }
  };

  // The step restores the values saved with it once it has loaded, which can predate an
  // extension; read the licence's current dates again after that.
  if (ko.isObservable(params.form?.loading)) {
    const loadedSubscription = params.form.loading.subscribe((loading) => {
      if (loading) return;
      loadedSubscription.dispose();
      this.getLatestTile();
    });
  }
  this.getLatestTile();
}



ko.components.register('fetch-updated-dates', {
  viewModel: viewModel,
  template: componentTemplate
});

export default viewModel;

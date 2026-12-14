import _ from 'underscore';
import ko from 'knockout';
import koMapping from 'knockout-mapping';
import uuid from 'uuid';
import arches from 'arches';
import CardComponentViewModel from 'viewmodels/card-component';
import { referenceLabel } from 'utils/reference-values';
import componentTemplate from 'templates/views/components/cards/default.htm';

function viewModel(params) {

const NODEGROUP_ID = params.nodegroupid;
const SEV_NODE = "3cfb8560-2a75-11f0-b5c0-62d3208fcf53";
const LIKELIHOOD_NODE = "7487478a-2a75-11f0-b5c0-62d3208fcf53";
const CALCULATED_RISK_NODE = "ceac4b20-2a75-11f0-b5c0-62d3208fcf53";

CardComponentViewModel.apply(this, [params]);

  if (this.tile.data[SEV_NODE] && ko.isObservable(this.tile.data[SEV_NODE])) {
    this.tile.data[SEV_NODE].subscribe(() => {
      this.tile.data[CALCULATED_RISK_NODE](this.calculateRisk());
    })
  }

  if (this.tile.data[LIKELIHOOD_NODE] && ko.isObservable(this.tile.data[LIKELIHOOD_NODE])) {
    this.tile.data[LIKELIHOOD_NODE].subscribe(() => {
      this.tile.data[CALCULATED_RISK_NODE](this.calculateRisk());
    })
  }

  this.fetchTileData = async (resourceId) => {

    const tilesResponse = await window.fetch(
      arches.urls.resource_tiles.replace('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', resourceId) +
        (NODEGROUP_ID ? `?nodeid=${NODEGROUP_ID}` : '')
    );

    const data = await tilesResponse.json();

    return data.tiles;
  };

  const scoreOf = (nodeId) => parseInt(referenceLabel(this.tile.data[nodeId]), 10);

  this.calculateRisk = () => {
    const severity = scoreOf(SEV_NODE);
    const likelihood = scoreOf(LIKELIHOOD_NODE);

    if (Number.isNaN(severity) || Number.isNaN(likelihood)) return 0;

    return severity * likelihood;
  };

  this.getLatestTile = async () => {
    try {
      const tiles = await this.fetchTileData(this.tile.resourceinstance_id);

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

  this.getLatestTile();
}



ko.components.register('get-calculated-risk', {
  viewModel: viewModel,
  template: componentTemplate
});

export default viewModel;

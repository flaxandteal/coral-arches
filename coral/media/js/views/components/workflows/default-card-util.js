import _ from 'underscore';
import ko from 'knockout';
import koMapping from 'knockout-mapping';
import uuid from 'uuid';
import arches from 'arches';
import CardComponentViewModel from 'viewmodels/card-component';
import AlertViewModel from 'viewmodels/alert';
import { resolvePrefilledNodes } from 'utils/reference-values';
import template from 'templates/views/components/workflows/default-card-util.htm';

function viewModel(params) {
  CardComponentViewModel.apply(this, [params]);

  this.graphid = params.graphid;
  this.graphids = params.graphids ? params.graphids : [this.graphid];
  this.labels = params.labels || [];
  this.title = ko.observable(params?.title || '')

  if (this.form.componentData.parameters.prefilledNodes) {
    resolvePrefilledNodes(this.form.componentData.parameters.prefilledNodes).then(
      (prefilled) => {
        Object.entries(prefilled).forEach(([nodeId, value]) => {
          const node = this.form.tile().data[nodeId];
          if (node) {
            node(value);
          }
        });
      }
    );
  }

  this.form
    .card()
    ?.widgets()
    .forEach((widget) => {
      widget.graphids = this.graphids ? this.graphids : [this.graphid];
      this.labels?.forEach(([prevLabel, newLabel]) => {
        if (widget.label() === prevLabel) {
          widget.label(newLabel);
        }
      });
    });

  /**
   * Overridden function saveMultiTiles from WorkflowComponentAbstract.
   *
   * Fixes:
   *   - Saving when no tiles are added
   *   - Clearing local storage after removing a tile
   *     so the tile won't exist when the user
   *     returns to that step
   */
  this.form.saveMultiTiles = async () => {
    // A second save while new tiles are still in flight would create each of them twice.
    // Not saving(): an untouched step starts with it set, which would block moving on.
    if (this.pendingTileSaves) return;
    this.form.complete(false);
    this.form.saving(true);
    this.previouslyPersistedComponentData = [];

    /**
     * Original version of this method that has been
     * overridden here didn't end the save if there
     * wasn't any tiles saved. Multi tile steps can
     * now progress if no data was provided.
     */
    if (this.tiles().length === 0 && this.tilesToRemove().length === 0) {
      this.form.complete(true);
      this.form.loading(true);
      this.form.saving(false);

      return;
    }

    const unorderedSavedData = ko.observableArray();

    this.form.tiles().forEach((tile) => {
      this.pendingTileSaves = (this.pendingTileSaves || 0) + 1;
      tile.save(
        () => {
          this.pendingTileSaves--;
        },
        (savedTileData) => {
          this.pendingTileSaves--;
          unorderedSavedData.push(savedTileData);
        }
      );
    });

    this.form.tilesToRemove().forEach((tile) => {
      tile.deleteTile(
        (response) => {
          this.form.alert(
            new AlertViewModel(
              'ep-alert-red',
              response.responseJSON.title,
              response.responseJSON.message,
              null,
              () => {
                return;
              }
            )
          );
        },
        () => {
          this.form.tilesToRemove.remove(tile);
          /**
           * This functionality wasn't needed
           */
          // if (this.tilesToRemove().length === 0) {
          //   //   this.complete(true);
          //   //   this.loading(true);
          //   //   this.saving(false);
          // }
        }
      );
    });

    if (!this.form.tiles().length) {
      this.form.complete(true);
      this.form.loading(true);
      this.form.saving(false);
      this.form.savedData([]);
    }

    const saveSubscription = unorderedSavedData.subscribe((savedData) => {
      if (savedData.length === this.form.tiles().length) {
        this.form.complete(true);
        this.form.loading(true);
        this.form.saving(false);

        const orderedSavedData = this.form.tiles().map((tile) => {
          return savedData.find((datum) => {
            return datum.tileid === tile.tileid;
          });
        });

        this.form.savedData(orderedSavedData.reverse());

        saveSubscription.dispose(); /* this-disposing subscription only runs once */
      }
    });
  };
}

ko.components.register('default-card-util', {
  viewModel: viewModel,
  template: template
});

export default viewModel;

import ko from 'knockout';
import koMapping from 'knockout-mapping';
import _ from 'underscore';
import WidgetViewModel from 'viewmodels/widget';
import moment from 'moment';
import datePickerWidgetTemplate from 'templates/views/components/widgets/datepicker.htm';
import datepicker from 'bindings/datepicker';
import datepickerClamp from 'bindings/datepicker-clamp';
import momentDate from 'bindings/moment-date';
import chosen from 'bindings/chosen';
import keyEventsClick from 'bindings/key-events-click';

/**
 * registers a datepicker-widget component for use in forms
 * @function external:"ko.components".datepicker-widget
 * @param {object} params
 * @param {date} params.value - the value being managed
 * @param {object} params.config -
 * @param {string} params.config.label - label to use alongside the text input
 * @param {string} params.config.minDate - Minimum date allowed to be chosen
 * @param {string} params.config.maxDate - Maximum date allowed to be chosen
 * @param {string} params.config.viewMode - The default view to display when the picker is shown. (Accepts: 'decades','years','months','days')
 * @param {string} params.config.dateFormat - Format of the date to display. (See moment.js' options for format: http://momentjs.com/docs/#/displaying/format/)
 */

var DatePickerWidget = function (params) {
  var self = this;
  params.configKeys = ['minDate', 'maxDate', 'viewMode', 'dateFormat', 'defaultValue'];
  if (
    params.config &&
    typeof params.config === 'function' &&
    params.config().maxDate === 'today'
  ) {
    const date = new Date();
    let day = date.getDate();
    let month = date.getMonth() + 1;
    let year = date.getFullYear();
    let currentDate = `${year}-${month}-${day}`;
    params.config.maxDate = moment(`${currentDate} 23:59:59`, 'YYYY-MM-DD HH:mm:ss');
    params.config().maxDate = moment(`${currentDate} 23:59:59`, 'YYYY-MM-DD HH:mm:ss');
  }
  WidgetViewModel.apply(this, [params]);

  if (self.node.config && ko.unwrap(self.node.config.dateFormat)) {
    this.dateFormat(ko.unwrap(self.node.config.dateFormat));
  }
  if (!ko.unwrap(this.dateFormat)) {
    this.dateFormat = ko.observable(self.node.datatypeLookup.date.config);
  }

  /**
   * Date format overriding logic
   */
  this.dateFormat('DD-MM-YYYY');
  this.dateValue = ko.observable();

  this.placeholder = this.config().placeholder;
  this.viewModeOptions = ko.observableArray([
    {
      id: 'days',
      name: 'Days'
    },
    {
      id: 'months',
      name: 'Months'
    },
    {
      id: 'years',
      name: 'Years'
    },
    {
      id: 'decades',
      name: 'Decades'
    }
  ]);

  this.onViewModeSelection = function (val, e) {
    this.viewMode(e.currentTarget.value);
  };

  this.on = this.config().on || 'Date of Data Entry';
  this.off = this.config().off || '';
  this.setvalue =
    this.config().setvalue ||
    function (self) {
      if (self.defaultValue() === self.on) {
        self.defaultValue(self.off);
      } else {
        self.defaultValue(self.on);
      }
    };

  this.setdefault =
    this.config().setdefault ||
    function (self) {
      if (self.defaultValue() === self.on) {
        self.defaultValue(self.off);
      } else {
        self.defaultValue(self.on);
      }
    };

  this.getdefault =
    this.config().getdefault ||
    ko.computed(function () {
      return this.defaultValue() == this.on;
    }, this);

  if (self.form && this.defaultValue() === 'Date of Data Entry') {
    if (this.value() === 'Date of Data Entry') {
      const today = new Date();
      this.value(today.toLocaleDateString('en-CA')); //"en-CA" formats the date in the desired format YYYY-MM-DD
      const parsedDate = moment(this.value(), 'YYYY-MM-DD');
      const formattedDate = parsedDate.format('DD-MM-YYYY');
      this.dateValue(formattedDate);
      const tileData = JSON.parse(self.tile._tileData());
      tileData[this.node.id] = today.toLocaleDateString('en-CA');
      self.tile._tileData(koMapping.toJSON(tileData));
      // In a multi-row step the editor's default isn't a change until the row is added.
      if (this.form.componentData?.tilesManaged !== 'many') {
        this.form.dirty(true);
      }
    }
  }

  this.clearDate = () => {
    this.value(null);
    this.dateValue(null);
  }

  if (this.value()) {
    const parsedDate = moment(this.value(), 'YYYY-MM-DD');
    const formattedDate = parsedDate.format('DD-MM-YYYY');
    this.dateValue(formattedDate);
  }

  /**
   * Date format overriding logic
   */
  this.dateValue.subscribe((value) => {
    if (!value) {
      this.value(null);
      return;
    }
    const parsedDate = moment(value, 'DD-MM-YYYY');
    const formattedDate = parsedDate.format('YYYY-MM-DD');
    this.value(formattedDate);
  }, this);

  this.value?.subscribe((value) => {
    // A reset tile (after a multi-row Add) clears the value; the shown date has to go with it.
    if (!value) {
      this.dateValue(null);
      return;
    }
    const parsedDate = moment(value, 'YYYY-MM-DD');
    const formattedDate = parsedDate.format('DD-MM-YYYY');
    this.dateValue(formattedDate);
  });

  this.disposables.push(this.getdefault);
};

export default ko.components.register('datepicker-widget', {
  viewModel: DatePickerWidget,
  template: datePickerWidgetTemplate
});

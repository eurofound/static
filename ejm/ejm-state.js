/* Stable, language-independent chart URLs. Values are validated against the loaded data. */
(function (root) {
  'use strict';
  const keys = ['country', 'metric', 'criterion', 'filter', 'period', 'view'];
  const slug = value => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const periodKey = value => (String(value ?? '').match(/\d{4}/g) || []).join('-');
  const select = (value, choices, fallback, encode = slug) => choices.find(choice => encode(choice) === encode(value)) ?? fallback;
  function restore(params, options) {
    const country = select(params.get('country'), options.countries, options.countries[0], options.countryKey);
    const metric = select(params.get('metric'), options.metrics, options.metrics[0]);
    const criterion = select(params.get('criterion'), options.criteria, options.criteria[0]);
    const filter = select(params.get('filter'), options.filters, 'All');
    const periods = options.periods(country, metric, criterion);
    const period = select(params.get('period'), periods, periods[0] ?? null, periodKey);
    const view = metric === 'Total employment' && params.get('view') === 'radar' ? 'radar' : 'bar';
    return {country, metric, criterion, filter, period, view};
  }
  function serialize(state, defaults, countryKey) {
    const encode = (key, value) => key === 'country' ? countryKey(value) : key === 'period' ? periodKey(value) : slug(value);
    return Object.fromEntries(keys.filter(key => state[key] != null && encode(key, state[key]) !== encode(key, defaults[key]))
      .map(key => [key, encode(key, state[key])]));
  }
  root.EJMState = {keys, slug, periodKey, restore, serialize};
})(typeof window === 'undefined' ? globalThis : window);

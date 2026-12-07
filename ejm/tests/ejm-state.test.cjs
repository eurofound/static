const test=require('node:test');
const assert=require('node:assert/strict');
require('../ejm-state.js');
const api=globalThis.EJMState;
const countryKey=value=>({'European Union':'EU',Belgium:'BE',Ireland:'IE'}[value]||String(value).toUpperCase());
const options={countries:['European Union','Belgium','Ireland'],countryKey,
  metrics:['Employment change','Employment level'],criteria:['Job-wage','Education','Broad job quality'],
  filters:['All','Gender','Core/non-core'],
  periods:(country,metric)=>metric==='Employment change'?['2019\ufffd2024','2011\ufffd2024','2011\ufffd2019']:['2024','2019','2011']};
test('default, invalid and stale URLs resolve to available defaults',()=>{
  for(const query of ['','country=XX&metric=nothing&criterion=nothing&filter=nothing&period=2100&view=radar']) {
    assert.deepEqual(api.restore(new URLSearchParams(query),options),{country:'European Union',metric:'Employment change',criterion:'Job-wage',filter:'All',period:'2019\ufffd2024',view:'bar'});
  }
});
test('URL uses stable codes and canonical periods rather than translated labels',()=>{
  const state=api.restore(new URLSearchParams('country=be&metric=employment-level&criterion=education&filter=gender&period=2019&lang=cs&theme=dark'),options);
  assert.deepEqual(state,{country:'Belgium',metric:'Employment level',criterion:'Education',filter:'Gender',period:'2019',view:'bar'});
  assert.equal(api.restore(new URLSearchParams('period=2011-2019'),options).period,'2011\ufffd2019');
});
test('serialize/restore round-trip every selectable metric, criterion, group and period',()=>{
  const defaults=api.restore(new URLSearchParams(),options);
  for(const country of options.countries)for(const metric of options.metrics)for(const criterion of options.criteria)for(const filter of options.filters)for(const period of options.periods(country,metric)){
    const state={country,metric,criterion,filter,period,view:'bar'};
    const params=api.serialize(state,{...defaults,period:options.periods(country,metric)[0]},countryKey);
    assert.deepEqual(api.restore(new URLSearchParams(params),options),state);
    assert(!('lang' in params));assert(!('theme' in params));assert(Object.values(params).every(v=>typeof v==='string'&&v.length<=200));
  }
  assert.deepEqual(api.serialize(defaults,defaults,countryKey),{});
});
test('unavailable years fall back after changing metric; radar requires its supported metric',()=>{
  assert.equal(api.restore(new URLSearchParams('metric=employment-level&period=2019-2024'),options).period,'2024');
  assert.equal(api.restore(new URLSearchParams('metric=employment-level&view=radar'),options).view,'bar');
  const withTotal={...options,metrics:[...options.metrics,'Total employment']};
  assert.equal(api.restore(new URLSearchParams('metric=total-employment&view=radar'),withTotal).view,'radar');
});

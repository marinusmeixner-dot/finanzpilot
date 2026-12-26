import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8');
const radar=JSON.parse(read('data/research-radar-v86.json'));
const ledger=JSON.parse(read('data/thesis-ledger-v86.json'));
const universe=JSON.parse(read('data/research-universe-v86.json'));
const html=read('index.html');
const insights=read('market-insights-v82.js');
const home=read('home-v48.js');
assert.equal(radar.schema_version,1);
assert.equal(ledger.schema_version,1);
assert.equal(radar.candidates.length,radar.total_issuers);
assert(radar.with_price_history>=9,'Radar must retain the audited seed histories and expand as public daily data arrives');
assert(radar.front_page_candidate_ids.every(id=>radar.candidates.some(c=>c.id===id)),'Every featured stock must exist in the dynamically scanned universe');
assert(radar.total_issuers>=45,'Search needs meaningful breadth across industries and countries');
assert(universe.equities.length>=40,'Universe cannot remain nine stock picks');
assert(new Set(radar.candidates.map(c=>c.id)).size===radar.total_issuers,'Issuer IDs must be unique');
assert(new Set(radar.candidates.map(c=>c.ticker)).size===radar.total_issuers,'No duplicate tickers');
assert(radar.candidates.some(c=>c.id==='basf'&&c.has_curated_dossier===false),'Scanner must discover researched names outside the old fixed nine');
assert(radar.candidates.some(c=>c.id==='microsoft'&&c.has_curated_dossier===true),'Original dossier must remain');
assert(radar.candidates.some(c=>c.research_priority==='insufficient_data'),'Missing prices are explicitly displayed, not invented');
assert(radar.candidates.every(c=>c.signals&&c.next_review&&c.research_disclaimer));
assert(radar.candidates.every(c=>c.research_priority!=='A_research_first'||c.editorial_evidence),'Top research priority needs an editorial source');
assert(radar.candidates.every(c=>c.benchmarks.every(b=>b.currency===c.currency)),'ETF comparison must not mix listing currency');
assert(ledger.events.length>0&&ledger.events.every(e=>e.classification==='public_research_queue_change_not_investment_decision'),'Immutable event records cannot be mistaken for trades');
assert(html.includes('market-radar-v86.js?v=91')&&html.includes('market-radar-v86.css?v=89'));
assert(html.indexOf('market-radar-v86.js?v=91')<html.indexOf('market-insights-v82.js?v=86'));
assert(insights.includes('FinanzPilotRadar?.dashboard?.()')&&insights.includes('FinanzPilotRadar.candidateDetail(selected)'));
assert(insights.includes('FinanzPilotRadar?.addendum?.(idea.id)'));
assert(home.includes('FinanzPilotRadar?.homePreview?.()'));
const events=[],listeners={};
const state={view:'marketideas'};
const localStorage={memory:new Map(),getItem(k){return this.memory.get(k)??null},setItem(k,v){this.memory.set(k,v)}};
const window={
 addEventListener(name,handler){listeners[name]=handler},
 render(){events.push('render')},
 FinanzPilotNavigation:{route(x){events.push('route:'+x)}},
 FinanzPilotInsights:{openIdea(x){events.push('open:'+x);return true;}}
};
const document={readyState:'loading',addEventListener(name,handler){listeners[name]=handler}};
const fetch=async url=>({ok:true,json:async()=>String(url).includes('thesis-ledger')?ledger:radar});
const context=vm.createContext({window,document,fetch,localStorage,state,Set,Map,Date,Intl,Math,Array,Number,String,URL,Promise,console});
vm.runInContext(read('market-radar-v86.js'),context,{filename:'market-radar-v86.js'});
const api=window.FinanzPilotRadar;
await api.load();
assert.equal(api.candidates.length,radar.total_issuers);
assert.equal(api.ledger.length,ledger.events.length);
const list=api.dashboard();
assert(list.includes('Neue Aktien entdecken'));
const dashboardIds=markup=>[...markup.matchAll(/data-fp86-open="([^"]+)"/g)].map(m=>m[1]);
const rankedDashboardIds=source=>{
 const selected=new Set(source.front_page_candidate_ids);
 return source.candidates.filter(c=>selected.has(c.id)&&c.lifecycle!=='archived').slice(0,50).map(c=>c.id);
};
assert.deepEqual(dashboardIds(list),rankedDashboardIds(radar),'Radar dashboard must show the live selection in ranking order');
assert(list.includes(String(radar.total_issuers)));
assert(list.includes('Recherche-Chancen')&&list.includes('Alle Unternehmen')&&list.includes('Archiv'));
// Exercise a ranking without Apple and verify the source link independently of live editorial data.
const alternateRadar=structuredClone(radar);
alternateRadar.front_page_candidate_ids=alternateRadar.front_page_candidate_ids.filter(id=>id!=='apple');
if(!rankedDashboardIds(alternateRadar).length){
 const eligible=alternateRadar.candidates.find(c=>c.id!=='apple'&&c.lifecycle!=='archived');
 assert(eligible,'Regression data needs a non-Apple candidate');
 alternateRadar.front_page_candidate_ids=[eligible.id];
}
// Include a source-gapped candidate even when every live featured issuer has evidence.
const gap=alternateRadar.candidates.find(c=>c.id!=='apple'&&c.lifecycle!=='archived'&&!alternateRadar.front_page_candidate_ids.includes(c.id));
assert(gap,'Regression fixture requires a second eligible issuer');
gap.editorial_evidence=null;
gap.editorial_age_days=null;
alternateRadar.front_page_candidate_ids.push(gap.id);
const alternateIds=rankedDashboardIds(alternateRadar);
const linked=alternateRadar.candidates.find(c=>c.id===alternateIds.find(id=>id!==gap.id));
const fixtureSource='https://example.org/issuer-filing';
linked.editorial_evidence={title:'Synthetic issuer filing',date:'2026-12-10',url:fixtureSource};
linked.editorial_age_days=0;
const alternateWindow={addEventListener(){}};
const alternateContext=vm.createContext({
 window:alternateWindow,document:{readyState:'loading',addEventListener(){}},localStorage,
 fetch:async url=>({ok:true,json:async()=>String(url).includes('thesis-ledger')?ledger:alternateRadar}),
 Set,Map,Date,Intl,Math,Array,Number,String,URL,Promise,console
});
vm.runInContext(read('market-radar-v86.js'),alternateContext,{filename:'market-radar-v86.js'});
const alternateApi=alternateWindow.FinanzPilotRadar;
await alternateApi.load();
const alternateList=alternateApi.dashboard();
assert.deepEqual(dashboardIds(alternateList),alternateIds);
assert(!dashboardIds(alternateList).includes('apple'),'The dashboard must not force Apple into the ranking');
const linkedCard=[...alternateList.matchAll(/<article class="fp86-card">[\s\S]*?<\/article>/g)]
 .map(m=>m[0]).find(card=>dashboardIds(card).includes(linked.id));
assert(linkedCard?.includes('Warum jetzt prüfen?')&&linkedCard.includes('2026-12-10')&&
 linkedCard.includes('Beleg der redaktionellen Meldung')&&linkedCard.includes('href="'+fixtureSource+'"'),
 'A ranked idea with fresh editorial evidence must show its date and source link');
const gapCard=[...alternateList.matchAll(/<article class="fp86-card">[\s\S]*?<\/article>/g)]
 .map(m=>m[0]).find(card=>dashboardIds(card).includes(gap.id));
assert(gapCard?.includes('fp88-catalyst-unchecked')&&gapCard.includes('Aktuell nur Kurs- und Branchen-Screening')&&
 !gapCard.includes('Beleg der redaktionellen Meldung'),'Source-gapped research candidates must remain distinguishable');
for(const c of radar.candidates.filter(c=>rankedDashboardIds(radar).includes(c.id)&&!c.editorial_evidence)){
 const liveCard=[...list.matchAll(/<article class="fp86-card">[\s\S]*?<\/article>/g)].map(m=>m[0]).find(card=>dashboardIds(card).includes(c.id));
 assert(liveCard?.includes('fp88-catalyst-unchecked')&&!liveCard.includes('Beleg der redaktionellen Meldung'),'Every live source gap must be explicitly marked');
}
assert(list.includes('keine günstige Bewertung')||list.includes('keine geprüfte Unterbewertung'));
const fresh=api.candidateDetail('basf');
assert(fresh.includes('BASF')&&fresh.includes('UMGEKEHRTE')===false,'Screen-only candidate must not reuse audited valuation as if available');
assert(fresh.includes('Keine')||fresh.includes('keine')||fresh.includes('noch keine'));
assert(fresh.includes('ETF-Alternative')&&fresh.includes('Originalquelle')&&fresh.includes('Eigene Investmentthese'));
const restored=api.addendum('microsoft');
assert(restored.includes('Renditevergleich')&&restored.includes('Thesen'));
// Verify the actual ranked front-page selection, not a historically featured ticker.
const expectedFront=radar.front_page_candidate_ids.map(id=>radar.candidates.find(c=>c.id===id)).filter(Boolean).slice(0,2);
assert(expectedFront.length>0,'Radar must supply front-page candidates');
const preview=api.homePreview();
const renderedIds=[...preview.matchAll(/data-fp86-open="([^"]+)"/g)].map(m=>m[1]);
assert.deepEqual(renderedIds,expectedFront.map(c=>c.id),'Front page must render the dynamically selected candidate IDs in ranking order');
const escHtml=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
for(const c of expectedFront) assert(preview.includes(escHtml(c.company)),'Front page must show the selected company name');
assert(api.findByTicker('AAPL')?.id==='apple');
assert(api.findByTicker('NASDAQ:MSFT')?.id==='microsoft');
const make=(dataset)=>({dataset,addEventListener(type,fn){this.onClick=fn}});
const tab=make({fp86Tab:'all'}),open=make({fp86Open:'apple'}),track=make({fp86Track:'apple'}),theses=make({}),ideas=make({});
const nodes={
 '[data-fp86-tab]':[tab],'[data-fp86-open]':[open],'[data-fp86-track]':[track],
 '[data-fp86-theses]':[theses],'[data-fp86-ideas]':[ideas]
};
api.bind({querySelectorAll:k=>nodes[k]||[]});
tab.onClick();
// Every active issuer must be reachable in the real "Alle Unternehmen" list,
// not just the first 120 rows of a growing research universe.
const activeIds=source=>source.candidates.filter(c=>c.lifecycle!=='archived').map(c=>c.id);
function collectAllPages(radarApi){
 const ids=[];
 for(let i=0;i<1000;i++){
  const markup=radarApi.dashboard();
  ids.push(...dashboardIds(markup));
  assert(!markup.includes('Missing Inc'),'All names must originate from the actual universe');
  const next=markup.match(/data-fp86-page="([^"]+)"[^>]*>Weiter<\/button>/);
  if(!next)return ids;
  const control=make({fp86Page:next[1]});
  radarApi.bind({querySelectorAll:k=>k==='[data-fp86-page]'?[control]:[]});
  control.onClick();
 }
 assert.fail('Pagination failed to terminate');
}
assert.deepEqual(collectAllPages(api),activeIds(radar),'Every active issuer must be reachable, in order, without duplicates');
assert(api.get('cgnx')?.company.includes('Cognex'),'Cognex must remain in the universe');
// Simulate a changed ranking placing Cognex at the end, not at a fixed offset.
const moved=alternateRadar.candidates.find(c=>c.id==='cgnx');
assert(moved,'Cognex fixture must exist');
alternateRadar.candidates=alternateRadar.candidates.filter(c=>c.id!==moved.id);
// Keep this regression meaningful even if the live active universe later shrinks.
const example=alternateRadar.candidates.find(c=>c.lifecycle!=='archived');
for(let i=0;activeIds(alternateRadar).length<120;i++){
 alternateRadar.candidates.push({...structuredClone(example),id:'fixture-issuer-'+i,ticker:'FIXTURE'+i,company:'Synthetic issuer '+i});
}
alternateRadar.candidates.push({...moved,lifecycle:'active'});
alternateRadar.total_issuers=alternateRadar.candidates.length;
await alternateApi.load(true);
const alternateTab=make({fp86Tab:'all'});
alternateApi.bind({querySelectorAll:k=>k==='[data-fp86-tab]'?[alternateTab]:[]});
alternateTab.onClick();
assert(activeIds(alternateRadar).indexOf('cgnx')>=120,'Fixture must exercise an issuer beyond the old cap');
assert.deepEqual(collectAllPages(alternateApi),activeIds(alternateRadar),'All active issuers, including late-ranked Cognex, must remain reachable');
const lastPage=alternateApi.dashboard();
assert(dashboardIds(lastPage).includes('cgnx'),'Cognex must render even at the last rank');
const previous=lastPage.match(/data-fp86-page="([^"]+)"[^>]*>Zurück<\/button>/);
assert(previous,'Last page must offer previous-page navigation');
const previousControl=make({fp86Page:previous[1]});
alternateApi.bind({querySelectorAll:k=>k==='[data-fp86-page]'?[previousControl]:[]});
previousControl.onClick();
assert(!dashboardIds(alternateApi.dashboard()).includes('cgnx'),'Previous navigation must move away from the last page');
alternateTab.onClick();
assert.equal(dashboardIds(alternateApi.dashboard())[0],activeIds(alternateRadar)[0],'Changing tabs resets pagination');
open.onClick();
assert(events.includes('open:apple'));
track.onClick();
assert(JSON.parse(localStorage.getItem('fp86_tracked_v1')).includes('apple'));
theses.onClick();ideas.onClick();
assert(events.includes('route:theses')&&events.includes('route:marketideas'));
assert(api.candidateDetail('unknown').includes('nicht gefunden'));
console.log('V86 PASS: dynamic discovery, all active issuers reachable with pagination, late-ranked Cognex regression, dynamic selections, audited data boundaries, benchmark comparisons, tracker and navigation.');

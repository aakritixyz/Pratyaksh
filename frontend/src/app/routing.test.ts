import {describe,expect,it} from 'vitest';
import {hasKnownCase,parseHash,routeFor} from './routing';

describe('hash routing',()=>{
  it('parses case and evidence routes',()=>{
    expect(parseHash('#/cases/CASE-1')).toMatchObject({page:'Overview',caseId:'CASE-1'});
    expect(parseHash('#/cases/CASE-1/audit?type=run.failed')).toMatchObject({page:'Audit',caseId:'CASE-1'});
    expect(parseHash('#/cases/CASE-1/evidence/EVID-2?tab=provenance')).toMatchObject({page:'Workbench',caseId:'CASE-1',evidenceId:'EVID-2',tab:'provenance'});
  });
  it('opens each examination section without a case',()=>{
    expect(parseHash('#/detection').page).toBe('Detection');
    expect(parseHash('#/authentication').page).toBe('Authentication');
    expect(parseHash('#/provenance').page).toBe('Provenance');
    expect(parseHash('#/explainability').page).toBe('Explainability');
    expect(routeFor('Explainability')).toBe('/explainability');
    expect(routeFor('Provenance')).toBe('/provenance');
    expect(parseHash('#/reports').page).toBe('Reports');
    expect(routeFor('Authentication')).toBe('/authentication');
    expect(routeFor('Reports')).toBe('/reports');
  });
  it('returns not found for unknown routes',()=>expect(parseHash('#/unknown')).toMatchObject({page:'NotFound'}));
  it('identifies an unknown case route',()=>expect(hasKnownCase(parseHash('#/cases/MISSING'),['CASE-1'])).toBe(false));
  it('builds report links',()=>expect(routeFor('Reports','CASE-1')).toBe('/cases/CASE-1/reports'));
  it('builds case activity links',()=>expect(routeFor('Audit','CASE-1')).toBe('/cases/CASE-1/audit'));
  it('parses viewer selection without trusting bad values',()=>{expect(parseHash('#/cases/C/evidence/E?t=12.4&start=1&end=2')).toMatchObject({positionMs:12400,startMs:1000,endMs:2000});expect(parseHash('#/cases/C/evidence/E?t=bad&start=4&end=2')).not.toHaveProperty('positionMs')});
  it('round-trips finding, run and layer state without breaking existing params',()=>{const path=routeFor('Workbench','CASE-1','EVID-2','Viewer',{findingId:'F-1',runId:'RUN-1',layer:'faces'});expect(parseHash(`#${path}&t=1`)).toMatchObject({findingId:'F-1',runId:'RUN-1',layer:'faces',positionMs:1000})});
});

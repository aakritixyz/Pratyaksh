import {describe,expect,it} from 'vitest';
import {classification,findingSchema,tone} from './model';
import {shouldLoadDevelopmentFixtures} from './data/fixtureSource';
import {loadFixturePayload} from './data/fixturePayload';

describe('development fixtures',()=>{
 it('is inert when disabled or API mode is active',()=>{expect(shouldLoadDevelopmentFixtures(false,false)).toBe(false);expect(shouldLoadDevelopmentFixtures(true,true)).toBe(false)});
 it('validates every finding and covers conservative states',async()=>{const fixture=await loadFixturePayload();const findings=fixture.findings;findings.forEach(f=>expect(findingSchema.safeParse(f).success).toBe(true));expect(new Set(findings.map(f=>f.execution_status))).toEqual(new Set(['completed','queued','running','failed','unsupported','not_applicable','cancelled']));expect(findings.some(f=>f.result==='no_indicators_detected')).toBe(true)});
 it('never treats unavailable as clean',async()=>{const fixture=await loadFixturePayload();const finding=fixture.findings.find(f=>f.execution_status==='unsupported')!;expect(classification(finding)).toBe('Unavailable');expect(tone(finding)).toBe('unavailable');expect(finding.result).toBeNull()});
 it('labels every score raw and uncalibrated',async()=>{const fixture=await loadFixturePayload();fixture.findings.filter(f=>f.score).forEach(f=>{expect(f.score!.calibration_status).toBe('Not calibrated');expect(f.score!.interpretation).toBe('Raw model score')})});
});

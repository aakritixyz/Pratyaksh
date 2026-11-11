import type {CaseRecord, Evidence, Finding, Note} from './model';

export function makeReportSnapshot(
  activeCase: CaseRecord,
  revision: number,
  preparer: string,
  sections: string[],
  evidence: Evidence[],
  findings: Finding[],
  notes: Note[],
) {
  return {
    schema_version: '1.0',
    project: 'PRATYAKSH',
    case: activeCase,
    revision,
    preparer,
    generated_at: new Date().toISOString(),
    fixture: evidence.some(item => item.fixture) || findings.some(finding => finding.fixture),
    sections,
    evidence: evidence.map(({source, ...record}) => record),
    findings,
    notes,
    limitations: [
      'A hash match only describes the bytes at the time of verification.',
      'Checks without a finding were not assessed for this report.',
      ...(findings.some(finding => finding.fixture) ? ['Sample findings are illustrative. No forensic inference was performed.'] : []),
    ],
  };
}

export type ReportSnapshot = ReturnType<typeof makeReportSnapshot>;

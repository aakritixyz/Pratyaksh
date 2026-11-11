import type {FindingCardModel} from '../../findings/viewModel';
export function ScopeCoverage({scope,coverage}:{scope:string;coverage:FindingCardModel['coverage']}){return <section className="finding-detail-block"><h5>Scope &amp; coverage</h5><p>{scope}</p><span>Run-level coverage</span><strong>{coverage.summary}</strong><small>{coverage.reported&&coverage.detail}</small></section>}

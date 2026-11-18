import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import type {Finding} from '../model';
import {PhotoScanResult} from './PhotoScanResult';

const finding = (patch: Partial<Finding> = {}) => ({
  category: 'synthetic_media', execution_status: 'completed', result: 'inconclusive',
  score: {value: 0.506, range: [0, 1], positive_class: 'Face forgery', interpretation: 'Raw score', calibration_status: 'uncalibrated'},
  location: {kind: 'region', label: 'Face 1'}, ...patch,
} as Finding);
const show = (...findings: Finding[]) => renderToStaticMarkup(<PhotoScanResult findings={findings}/>);

describe('plain-language photo result', () => {
  it('explains a known pilot review signal without inventing a final verdict', () => {
    const f = finding({method_version: 'pratyaksh-still-images-backbone-20261112'});
    f.score = {...f.score!, value: 1};
    const html = show(f);
    expect(html).toContain('Possible face editing: review needed');
    expect(html).toContain('cannot confirm a swap');
    expect(html).not.toContain('We could not tell from this image');
    expect(f.result).toBe('inconclusive');
  });
  it('does not treat a located face as a positive finding', () => {
    expect(show(finding())).toContain('We could not tell from this image');
    expect(show(finding())).not.toContain('face check found patterns');
  });
  it('uses a positive face finding even when another check is inconclusive', () => {
    expect(show(finding(), finding({result: 'indicators_detected'}))).toContain('The face check found patterns');
  });
  it('does not convert an unavailable check into a clear result', () => {
    expect(show(finding({result: 'no_indicators_detected'}), finding({execution_status: 'failed', result: null}))).toContain('We could not tell');
  });
  it('explains that negative checks do not prove authenticity', () => {
    expect(show(finding({result: 'no_indicators_detected'}))).toContain('This does not prove it is genuine');
  });
  it('does not infer a verdict from an uncalibrated score', () => {
    const f = finding();
    f.score = {...f.score!, value: 1};
    expect(show(f)).toContain('We could not tell');
  });
  it('shows progress for a pending check', () => {
    expect(show(finding({execution_status: 'running', result: null}))).toContain('Checking this image');
  });
  it('keeps metadata out of the synthetic-media assessment', () => {
    expect(show(finding({category: 'tampering', result: 'indicators_detected'}))).toContain('Run a scan');
  });
});

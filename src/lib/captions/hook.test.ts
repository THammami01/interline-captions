import { describe, expect, it } from 'vitest';
import { parseCaptionUrl } from './hook';

const PAGE = 'https://www.youtube.com/watch?v=8rLrQFRkrgE';

describe('parseCaptionUrl', () => {
  it('accepts the json3 caption requests the player makes', () => {
    const url = parseCaptionUrl('/api/timedtext?v=8rLrQFRkrgE&lang=de&fmt=json3&kind=asr', PAGE);
    expect(url?.searchParams.get('lang')).toBe('de');
    expect(url?.searchParams.get('kind')).toBe('asr');
    expect(parseCaptionUrl('https://www.youtube.com/api/timedtext?lang=de&fmt=json3', PAGE)).not.toBeNull();
    expect(parseCaptionUrl('https://m.youtube.com/api/timedtext?lang=de&fmt=json3', PAGE)).not.toBeNull();
  });

  it('ignores everything else', () => {
    expect(parseCaptionUrl('/api/timedtext?lang=de&fmt=srv3', PAGE)).toBeNull();
    expect(parseCaptionUrl('/api/timedtext?lang=de', PAGE)).toBeNull();
    expect(parseCaptionUrl('/api/timedtext?fmt=json3', PAGE)).toBeNull();
    expect(parseCaptionUrl('/youtubei/v1/player', PAGE)).toBeNull();
    expect(parseCaptionUrl('https://evil.example/api/timedtext?lang=de&fmt=json3', PAGE)).toBeNull();
    expect(parseCaptionUrl('https://notyoutube.com/api/timedtext?lang=de&fmt=json3', PAGE)).toBeNull();
    expect(parseCaptionUrl('http://[bad', PAGE)).toBeNull();
  });
});

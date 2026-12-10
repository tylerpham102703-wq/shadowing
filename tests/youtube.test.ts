import { describe, expect, it } from 'vitest';
import { buildYouTubeWatchUrl, extractYouTubeVideoId } from '../src/lib/youtube';

describe('extractYouTubeVideoId', () => {
  it('parses standard watch URLs with extra parameters', () => {
    expect(
      extractYouTubeVideoId('https://www.youtube.com/watch?v=M7lc1UVf-VE&t=42s')
    ).toBe('M7lc1UVf-VE');
    expect(
      extractYouTubeVideoId('youtube.com/watch?feature=share&v=dQw4w9WgXcQ')
    ).toBe('dQw4w9WgXcQ');
  });

  it('parses shortlinks, shorts, embed, and live URLs', () => {
    expect(extractYouTubeVideoId('https://youtu.be/M7lc1UVf-VE?si=abc')).toBe(
      'M7lc1UVf-VE'
    );
    expect(extractYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe(
      'dQw4w9WgXcQ'
    );
    expect(
      extractYouTubeVideoId('https://www.youtube-nocookie.com/embed/M7lc1UVf-VE')
    ).toBe('M7lc1UVf-VE');
    expect(extractYouTubeVideoId('https://www.youtube.com/live/M7lc1UVf-VE')).toBe(
      'M7lc1UVf-VE'
    );
  });

  it('accepts a raw 11-character ID and rejects invalid inputs', () => {
    expect(extractYouTubeVideoId('M7lc1UVf-VE')).toBe('M7lc1UVf-VE');
    expect(extractYouTubeVideoId('https://vimeo.com/123456')).toBeNull();
    expect(extractYouTubeVideoId('not-a-valid-url')).toBeNull();
    expect(extractYouTubeVideoId('')).toBeNull();
  });

  it('builds canonical watch URL', () => {
    expect(buildYouTubeWatchUrl('M7lc1UVf-VE')).toBe(
      'https://www.youtube.com/watch?v=M7lc1UVf-VE'
    );
  });
});

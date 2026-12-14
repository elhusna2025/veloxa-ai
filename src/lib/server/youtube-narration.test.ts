import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { youtubeNarratorDelivery } from '../youtube-production';
import { paceYouTubeSpeech, youtubeSpeechBounds } from './youtube-speech-pacing';
import { readIndonesianSpeech, retakeAchirdRate, splitAchirdChapter } from './youtube-indonesian-voice';
import { sceneSubtitles } from './youtube-production-renderer';

test('narrator direction includes the voiceover brief but excludes other sections', () => {
  assert.equal(youtubeNarratorDelivery({ delivery: 'Jeda alami.', topic: 'Cerita kota\n- Voice-over: Suara pria dalam dan tegas.\n- Musik: instrumental.' }), 'Jeda alami. Suara pria dalam dan tegas.');
  assert.equal(youtubeNarratorDelivery({ delivery: 'Santai.', topic: 'Cerita kota' }), 'Santai.');
});

test('shot changes reserve breathing space, keep existing pauses and retain all recorded samples', () => {
  const speech = Buffer.alloc(48000);
  for (let i = 0; i < speech.length; i += 2) speech.writeInt16LE(1200, i);
  const withPause = Buffer.concat([Buffer.alloc(24000), speech, Buffer.alloc(38400)]);
  const result = paceYouTubeSpeech(Buffer.concat([speech, withPause]), [1, 2.3], ['Ke mana?', 'Ke pasar.']);
  assert.deepEqual(result.sceneDurations, [1.96, 2.3]);
  assert.deepEqual(result.pcm.subarray(.32 * 48000, 1.32 * 48000), speech);
  assert.deepEqual(result.pcm.subarray(1.96 * 48000), withPause);
  const captions = sceneSubtitles('Ke mana?', 49, 1280, 720, youtubeSpeechBounds(result.pcm.subarray(0, 1.96 * 48000)));
  assert.match(captions, /Dialogue: 0,0:00:00.32,0:00:01.32/);
  assert.throws(() => paceYouTubeSpeech(speech, [.8], ['Halo.']));
  assert.throws(() => paceYouTubeSpeech(Buffer.alloc(48000), [1], ['Halo.']));
});

test('Achird accepts only complete mono PCM at the scene sample rate', () => {
  const header = Buffer.alloc(44);
  header.write('RIFF'); header.writeUInt32LE(40, 4); header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(24000, 24); header.writeUInt16LE(16, 34); header.write('data', 36);
  header.writeUInt32LE(4, 40);
  const samples = Buffer.from([0, 4, 0, 5]);
  const wav = Buffer.concat([header, samples]);
  assert.deepEqual(readIndonesianSpeech(wav), samples);
  assert.throws(() => readIndonesianSpeech(wav.subarray(0, 46)));
  wav.writeUInt32LE(48000, 24);
  assert.throws(() => readIndonesianSpeech(wav));
});

test('a chapter take keeps speech and short pauses intact across picture changes', () => {
  const word = Buffer.alloc(4800);
  for (let i = 0; i < word.length; i += 2) word.writeInt16LE(1200, i);
  const phrase = Buffer.concat([word, Buffer.alloc(12000), word]);
  const marker = Buffer.alloc(2 * 48000);
  const take = Buffer.concat([phrase, marker, phrase, marker, phrase]);
  const split = splitAchirdChapter(take, 3);
  assert.ok(split);
  const trimmedBreak = Buffer.alloc(19200);
  assert.deepEqual(split.pcm, Buffer.concat([phrase, trimmedBreak, phrase, trimmedBreak, phrase]));
  assert.equal(split.sceneDurations.reduce((sum, v) => sum + Math.round(v * 24000), 0), split.pcm.length / 2);
  assert.equal(splitAchirdChapter(take, 2), undefined);
  assert.equal(splitAchirdChapter(phrase, 2), undefined);
  assert.equal(splitAchirdChapter(marker, 1), undefined);
});

test('Achird retakes adjust a still-short take and a long take from their actual rates and durations', () => {
  assert.equal(retakeAchirdRate(.82, 42, 60), .65);
  assert.equal(retakeAchirdRate(1, 42, 60), .7);
  assert.equal(retakeAchirdRate(1.16, 73, 60), 1.41);
  assert.equal(retakeAchirdRate(1.3, 85, 60), 1.5);
});

import { speechCues } from './youtube-speech-cues';
import { youtubeWebVtt } from '../youtube-captions';
import { parseYouTubeScript } from '../youtube-script-import';

test('one measured pause drives burned and downloadable captions across the opening', () => {
  const line = 'The gate was locked. The women came back.';
  const pcm = Buffer.concat([Buffer.alloc(4800), Buffer.alloc(48000,12), Buffer.alloc(43200), Buffer.alloc(67200,10), Buffer.alloc(28800)]);
  const bounds = youtubeSpeechBounds(pcm);
  const cues = speechCues(line,100,1280,720,bounds,pcm);
  assert.deepEqual(cues, [{start:10,end:128,text:'The gate was locked.'},{start:200,end:340,text:'The women came back.'}]);
  assert.match(sceneSubtitles(line,100,1280,720,bounds,cues), /0:00:02.00,0:00:03.40/);
  const script = parseYouTubeScript('Minute 1 — Gate\nNarrator: ' + line);
  assert.match(youtubeWebVtt(script,[100],150,[cues]),/00:00:08.000 --> 00:00:09.400/);
  assert.doesNotMatch(youtubeWebVtt(script,[100],150,[[{start:0,end:88,text:'old edit'}]]), /old edit/);
});

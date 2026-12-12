import test from 'node:test';
import assert from 'node:assert/strict';
import { mix, take } from './sound';

const raw = Buffer.alloc(48000);
for (let i=0;i<24000;i++) raw.writeInt16LE(Math.round(9000*Math.sin(i/14)),2*i);

test('adds only missing silence; dry track and every sample are preserved',()=>{
  const cue = {mood:'quiet', pause:1} as const;
  const a = take(raw,cue);
  const b = take(a.voice,cue);
  assert.equal(a.frames,50);
  assert(a.voice.subarray(0,raw.length).equals(raw));
  assert(b.voice.equals(a.voice));
  assert(mix(a.voice,cue,0).equals(a.voice));
});

test('reject silent recordings and invalid cues',()=>{
  assert.throws(()=>take(Buffer.alloc(4800),{mood:'warm'}),/speech/);
  assert.throws(()=>take(raw,{mood:'warm',pause:NaN}),/pause/);
  assert.throws(()=>take(raw,{mood:'warm',effects:[{type:'engine',at:1}]}),/effect/);
});

test('score is repeatable, does not clip, fades out and stays on timeline',()=>{
  const a = take(raw,{mood:'hopeful'});
  const cue = {mood:'hopeful' as const,rain:true,effects:[{type:'bell' as const,at:.25}]};
  const wet = mix(a.voice,cue,7);
  assert.equal(wet.length,a.voice.length);
  assert(!wet.equals(a.voice));
  assert(wet.equals(mix(a.voice,cue,7)));
  assert.equal(wet.readInt16LE(wet.length-2),0);
  const hot = Buffer.alloc(48000);
  for(let i=0;i<hot.length;i+=2) hot.writeInt16LE(i%4 ? 32000 : -32000,i);
  assert(mix(hot,cue,0).equals(hot));
});

test('expressive mix brings up the score and keeps the same speech timeline',()=>{
  const cue = {mood:'uncertain' as const,effects:[{type:'bell' as const,at:.31}]};
  const voice = take(raw,cue).voice;
  const power = (mixdown: Buffer) => {
    assert.equal(mixdown.length,voice.length);
    let total = 0;
    for(let i=0;i<voice.length;i+=2) total += (voice.readInt16LE(i)-mixdown.readInt16LE(i))**2;
    return total;
  };
  assert(power(mix(voice,{...cue,expressive:true},0))>power(mix(voice,cue,0)));
});

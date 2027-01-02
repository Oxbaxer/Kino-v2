// Playing a title of another Kino. The player, its keys, the app and the Chromecast stay the same: only where the film comes from and who is
// told where the viewer is change. Both go through our own service (services/federation/watch.mjs); our server knows nothing of these titles.
// A title is named « far.<kino>.<id> », an episode « far.<kino>.<id>.<season>.<number> ».
// API: window.KinoFar = { idOf(kino, id), parse(id), shape(t), going(card), info(id, play, origin), gone(info) }
(function () {
  'use strict';
  const TICKS = 1e7;
  const EP = typeof window === 'undefined' ? require('./episodes.js') : window.KinoEpisodes;

  const idOf = (kino, id) => `far.${kino}.${id}`;
  /** { kino, id, episode? } of a name, or null when it is one of our titles. */
  function parse(name) {
    const [far, kino, id, s, e] = String(name).split('.');
    return far === 'far' && kino && id ? { kino, id, ...(e ? { episode: [Number(s), Number(e)] } : {}) } : null;
  }

  const part = (m, length) => (m?.at > 0 && (m.length || length) ? Math.min(0.99, m.at / (m.length || length)) : 0);
  const placeIn = (list) => { const e = EP.upNext(list); return e ? [e.season, e.ep, e.seen === 1 ? 0 : e.seen] : null; };

  /** What the service says of a title, as the player and the list of episodes know them (live.js). An episode without a number cannot be asked for. */
  function shape(t) {
    const id = idOf(t.kino, t.id);
    const mark = new Map((t.marks || []).map((m) => [`${m.s}.${m.e}`, m]));
    const common = { ...t, live: true, other: true, id, farId: t.id, mins: t.mins || 1, seconds: (t.mins || 1) * 60 };
    if (t.kind !== 'serie') { const m = mark.get('0.0'); return { ...common, progress: part(m, common.seconds), played: Boolean(m?.done), versions: [] }; }
    const all = EP.ordered(t.seasons.flatMap(([s, list]) => list.filter(([n]) => n > 0).map(([n, name, mins]) => {
      const m = mark.get(`${s}.${n}`);
      return { id: `${id}.${s}.${n}`, season: s, ep: n, title: name || tr('Épisode {x}', { x: n }), seconds: (mins || 1) * 60, mins: mins || 1, seen: part(m, mins * 60) || (m?.done ? 1 : 0), lastPlayed: m?.seen || 0, line: '', seasonName: '', image: '' };
    })));
    const numbers = [...new Set(all.map((e) => e.season))];
    return { ...common, progress: 0, versions: [], episodeList: all, seasonNumbers: numbers, episodes: numbers.map((s) => all.filter((e) => e.season === s).length), at: placeIn(all), played: all.length > 0 && all.every((e) => e.seen >= 1 || !e.season) };
  }

  /** A card of « Reprendre »: the title with the one episode it goes on with. */
  function going(c) {
    const { s, e, at, length, name } = c.place;
    const title = { ...c, seasons: [[s, [[e, name, Math.round(length / 60)]]]], marks: at > 0 ? [{ s, e, at, length }] : [] };
    return shape(c.kind === 'serie' ? title : { ...title, mins: Math.round(length / 60) || c.mins });
  }

  /** What the service answers to « play », as playback.js describes a film. `say`: how playback.js names the tracks. */
  function info(id, p, origin, say) {
    const base = origin + p.url.slice(0, p.url.lastIndexOf('/') + 1);
    const hls = p.mode === 'hls';
    return {
      far: true, play: p.play, itemId: id, mediaSourceId: id, playSessionId: '', mode: hls ? 'transcode' : 'direct', url: origin + p.url, isHls: hls, mimeType: p.type, playMethod: hls ? 'Transcode' : 'DirectPlay',
      audioTracks: p.audio.map((a) => say.audioTrack({ Index: a.index, Language: a.lang, Codec: a.codec, Channels: a.channels, IsDefault: a.default })),
      subtitleTracks: p.subs.map((s) => ({
        ...say.subtitleTrack({ Index: s.index, Language: s.lang, Codec: s.codec, IsDefault: s.default, IsForced: s.forced, IsHearingImpaired: s.sdh, IsTextSubtitleStream: !s.image, DeliveryMethod: s.how === 'burn' ? 'Encode' : 'Embed' }),
        isExternal: s.how === 'file', vttUrl: s.how === 'file' ? `${base}sub/${s.index}.vtt` : null,
      })),
      durationTicks: p.seconds * TICKS, sourceWidth: p.width, trickplay: null,
      chapters: p.chapters.map(([at, name]) => ({ startTicks: at * TICKS, name })),
      segments: p.marks.map(([kind, from, to]) => ({ Type: kind, StartTicks: from * TICKS, EndTicks: to * TICKS })),
    };
  }

  if (typeof window === 'undefined') { module.exports = { idOf, parse, shape, going, info }; return; }
  window.KinoFar = { idOf, parse, shape, going, info, gone: async () => false };
  const PB = window.KinoPlayback;
  if (!window.KinoLive || !PB) return;

  let last = '';   // what this page plays from another Kino: the next one takes its place there
  const ours = { ...PB };
  const post = (path, body) => window.KinoOthers.post(path, body);
  async function getPlaybackInfo(id, options = {}) {
    const far = parse(id);
    if (!far) return ours.getPlaybackInfo(id, options);
    const rate = options.maxBitrate || PB.DEFAULT_MAX_BITRATE;
    const p = await post('/play', {
      ...far, screen: PB.screen(options.profile, rate), rate, audio: options.audioIndex, subs: options.subtitleIndex, at: (options.startTicks || 0) / TICKS, ...(last ? { instead: last } : {}),
    });
    last = p.play;
    return info(id, p, location.origin, PB);
  }
  const beat = (i, ticks, more = {}) => post('/beat', { play: i.play, ...(ticks == null ? {} : { at: ticks / TICKS }), ...more });
  const over = (i, ticks) => { if (last === i.play) last = ''; return beat(i, ticks, { over: true }); };
  Object.assign(PB, {
    getPlaybackInfo,
    reportStart: (i, ticks) => (i.far ? beat(i, ticks) : ours.reportStart(i, ticks)),
    reportProgress: (i, o = {}) => (i.far ? beat(i, o.positionTicks) : ours.reportProgress(i, o)),
    reportStopped: (i, ticks) => (i.far ? over(i, ticks) : ours.reportStopped(i, ticks)),
  });
  /** The film was prepared and will not be played, or is over: the other Kino gets its place back. */
  window.KinoFar.release = (i) => over(i).catch(() => {});
  /** After a failure: whether the other Kino still lends this film. */
  window.KinoFar.gone = (i) => beat(i, null, { failed: true }).then((r) => r.gone, () => false);
})();

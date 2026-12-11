/*
 * 3d/triks.js – ny animasjon for triksing (sjonglering) i 3.0-motoren.
 * Leser samme spesifikasjon som 2.0: { juggle: { seq: ['rf','lf','rt','lt','h', …], ball, count, etter } }.
 *
 * Hva som er nytt mot 2.0:
 *  - Ballen løftes opp med tåa fra bakken i stedet for å sveve opp.
 *  - Foten møter ballen på vei opp (ladning → treff → følge gjennom → ned), med låst ankel og flat vrist.
 *  - Støttebeinet fjærer: litt ned før touchen og strekk i treffet. Overkroppen veier over mot støttebeinet.
 *  - Armene balanserer (motsatt arm høyest), blikket følger ballen.
 *  - Ballen flyr i en ekte bue mellom touchene (fysikk, g = 9,81), med høyde etter kroppsdelen.
 */
import { K, KP, med, lesPose, segNokler, punktKart, lokalTilKart, ballNaa, ballFly, ballRull, ballFast } from './kjerne.js';

/* Tid mellom touchene, etter hva som kommer NESTE gang (lengre opp til hodet). */
const LUFT = { f: 0.64, t: 0.7, h: 0.8 };
const luft = (ty) => LUFT[ty === 'h' ? 'h' : ty[1]] || 0.64;

const motsatt = (s) => (s === 'l' ? 'r' : 'l');

/* Grunnstilling mellom touchene: myke knær, armene ut for balanse, blikket ned mot ballen. */
function noytral(sist, blikk) {
  const p = { base: 'stand', pitch: 4, sp: 7, hp: blikk, lsa: 40, rsa: 40, lsf: 8, rsf: 8, lef: 38, ref: 38, lhf: 14, rhf: 14, lkf: 20, rkf: 20, laf: 4, raf: 4 };
  if (sist) {
    /* Litt etterslep fra forrige touch: den andre armen er fortsatt ute */
    const o = motsatt(sist);
    p[o + 'sa'] = 48;
    p.roll = (sist === 'l' ? 1 : -1) * 2;
  }
  return p;
}

/* Fot: s er foten som treffer. Støttebeinet er o. sg: +1 = venstre (figurens +X). */
function fot(s, fase) {
  const o = motsatt(s);
  const sg = s === 'l' ? 1 : -1;
  const p = { base: 'stand', pitch: 4, sp: 8, roll: -sg * 4, sr: -sg * 2 };
  med(p, o, { hf: 16, kf: fase === 'lad' ? 26 : fase === 'treff' ? 12 : 18, ha: 3, sa: 52, sf: 14, ef: 34 });
  med(p, s, { sa: 30, sf: -6, ef: 40, fl: 0 });
  if (fase === 'lad') { med(p, s, { hf: 6, kf: 46, af: 18, ha: 2 }); p.hp = 40; }
  else if (fase === 'treff') { med(p, s, { hf: 40, kf: 40, af: -2, ha: 4 }); p.hp = 44; }
  else { med(p, s, { hf: 50, kf: 48, af: -6, ha: 4 }); p.hp = 34; }
  return p;
}

/* Lår: kneet løftes til hoftehøyde, låret flatt i treffet. */
function lar(s, fase) {
  const o = motsatt(s);
  const sg = s === 'l' ? 1 : -1;
  const p = { base: 'stand', pitch: 1, sp: 4, roll: -sg * 3, hp: 38 };
  med(p, o, { hf: 12, kf: fase === 'lad' ? 24 : 10, sa: 48, sf: 10, ef: 36 });
  med(p, s, { sa: 34, sf: -4, ef: 40, fl: 0 });
  if (fase === 'lad') med(p, s, { hf: 44, kf: 70, af: 18 });
  else if (fase === 'treff') med(p, s, { hf: 90, kf: 92, af: 22 });
  else med(p, s, { hf: 98, kf: 100, af: 22 });
  return p;
}

/* Hode: knærne bøyes og strekkes i treffet, hodet bakover så pannen treffer. */
function hode(fase) {
  if (fase === 'lad') return { base: 'stand', pitch: 2, sp: -2, hp: -26, lhf: 26, rhf: 26, lkf: 40, rkf: 40, laf: 10, raf: 10, lsa: 42, rsa: 42, lsf: 12, rsf: 12, lef: 50, ref: 50 };
  if (fase === 'treff') return { base: 'stand', pitch: -2, sp: -10, hp: -42, lhf: 8, rhf: 8, lkf: 10, rkf: 10, laf: -8, raf: -8, lsa: 46, rsa: 46, lsf: 18, rsf: 18, lef: 46, ref: 46 };
  return { base: 'stand', pitch: 0, sp: -6, hp: -30, lhf: 12, rhf: 12, lkf: 18, rkf: 18, lsa: 44, rsa: 44, lsf: 14, rsf: 14, lef: 46, ref: 46 };
}

function stilling(ty, fase) {
  if (ty === 'h') return hode(fase);
  return ty[1] === 't' ? lar(ty[0], fase) : fot(ty[0], fase);
}

/* Der ballen treffer kroppsdelen (midten av ballen). */
function treffPunkt(pk, ty) {
  if (ty === 'h') return [pk.headTop[0], pk.headTop[1] + 0.1, pk.headTop[2]];
  const s = ty[0];
  if (ty[1] === 't') return [pk[s + 'Thigh'][0], pk[s + 'Thigh'][1] + 0.16, pk[s + 'Thigh'][2]];
  return [pk[s + 'Foot'][0], pk[s + 'Foot'][1] + 0.14, pk[s + 'Foot'][2]];
}

export function segTriks(st, a, ctx) {
  const id = a.ball || 'b';
  const seq = (a.seq && a.seq.length ? a.seq : ['rf', 'lf', 'rf', 'lf']).map((x) => String(x).toLowerCase());
  const forste = seq[0] === 'h' || seq[0][1] !== 'f' ? 'r' : seq[0][0];
  const keys = [KP(0, st.pose || lesPose('stand'))];
  const kontakter = [];
  const counts = [];

  /* 1. Løftet: ballen ligger foran foten, tåa går under og vipper den opp. */
  const loft = { base: 'stand', pitch: 6, sp: 10, hp: 46, lsa: 30, rsa: 30, lef: 30, ref: 30 };
  med(loft, motsatt(forste), { hf: 14, kf: 22 });
  const loftUnder = med(Object.assign({}, loft), forste, { hf: 10, kf: 22, af: -30, fl: 0 });
  const loftVipp = med(Object.assign({}, loft), forste, { hf: 30, kf: 26, af: -34, fl: 0 });
  keys.push(K(0.28, noytral(null, 46)));
  keys.push(K(0.46, loftUnder));
  keys.push(K(0.58, loftVipp));
  const pkVipp = punktKart(st, lesPose(loftVipp));
  const vippPunkt = [pkVipp[forste + 'Toe'][0], 0.16, pkVipp[forste + 'Toe'][2]];

  /* 2. Touchene. Første touch kommer når ballen har nådd ca. hoftehøyde og er på vei ned. */
  let t = 0.58 + 0.62;
  seq.forEach((ty, i) => {
    const g = luft(ty);
    const ladT = t - Math.min(0.2, g * 0.32);
    if (ladT > keys[keys.length - 1].t + 0.04) keys.push(K(ladT, stilling(ty, 'lad')));
    keys.push(K(t, stilling(ty, 'treff'), { e: 'out' }));
    const pk = punktKart(st, lesPose(stilling(ty, 'treff')));
    kontakter.push({ t, p: treffPunkt(pk, ty) });
    counts.push(t);
    const neste = seq[i + 1];
    const gN = neste ? luft(neste) : 0.7;
    keys.push(K(t + Math.min(0.12, gN * 0.2), stilling(ty, 'folg')));
    /* Ned igjen i grunnstillingen før neste lading, blikket opp mot ballen i toppen */
    if (gN > 0.5) keys.push(K(t + gN * 0.5, noytral(ty === 'h' ? null : ty[0], ty === 'h' ? 0 : 18)));
    t += gN;
  });

  /* 3. Ballen tas ned: dempes på foten og blir liggende foran. */
  const sist = kontakter[kontakter.length - 1];
  const tNed = sist.t + 0.7;
  keys.push(K(tNed - 0.08, noytral(null, 40)));
  keys.push(K(tNed + 0.35, a.etter || 'stand'));
  const seg = segNokler(st, keys);
  seg.counts = a.count === false ? null : counts;

  /* Ballbanen */
  const ev = ctx.step.ballEv[id];
  const bp = ballNaa(ctx, id);
  const foran = lokalTilKart(st, (forste === 'l' ? -1 : 1) * 0.1, 0.36);
  ev.push(ballRull(bp, [foran[0], 0.11, foran[1]], ctx.t, ctx.t + 0.4));
  ev.push(ballFast([foran[0], 0.11, foran[1]], ctx.t + 0.4, ctx.t + 0.58));
  ev.push(ballFly(vippPunkt, kontakter[0].p, ctx.t + 0.58, ctx.t + kontakter[0].t));
  for (let i = 0; i < kontakter.length - 1; i++) {
    ev.push(ballFly(kontakter[i].p, kontakter[i + 1].p, ctx.t + kontakter[i].t, ctx.t + kontakter[i + 1].t));
  }
  const ned = lokalTilKart(st, 0.08, 0.42);
  ev.push(ballFly(sist.p, [ned[0], 0.11, ned[1]], ctx.t + sist.t, ctx.t + sist.t + 0.62));
  ev.push(ballRull([ned[0], 0.11, ned[1]], [ned[0], 0.11, ned[1] + 0.0001], ctx.t + sist.t + 0.62, ctx.t + sist.t + 0.9));
  return seg;
}

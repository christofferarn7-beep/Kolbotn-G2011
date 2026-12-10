// Innlogging som i 2.0: brukernavn og passord. Første gang og nytt passord med kode fra treneren.
import lag from 'virtual:lag';
import { data } from '../data/index.js';
import { esc, fil } from '../util.js';

const BRUKERNAVN = /^[a-z0-9][a-z0-9._-]{2,29}$/;

function ramme(tittel, under, skjema, lenker) {
  return `<main class="inngang">
    <div class="inngang-merke"><img src="${esc(fil(lag.logo))}" alt="${esc(lag.logoAlt)}" width="48" height="56">
      <div class="topp-tekst"><h1 class="h1">${esc(tittel)}</h1><p class="meta">${esc(under)}</p></div></div>
    ${skjema}
    <div class="lenker">${lenker}</div>
  </main>`;
}

const felt = (id, navn, etikett, type = 'text', ekstra = '', hjelp = '') =>
  `<div class="felt"><label for="${id}">${etikett}</label><input id="${id}" name="${navn}" type="${type}" ${ekstra} required>${hjelp ? `<span class="hjelp">${hjelp}</span>` : ''}</div>`;
const feil = '<p class="feilmelding" role="alert" hidden></p>';

export function visInngang(r) {
  if (r === 'forste-gang') {
    return ramme('Første gang', 'Bruk koden du har fått fra treneren, og lag ditt eget brukernavn og passord.',
      `<form class="skjema" data-inngang="forste-gang" novalidate>
        ${felt('kode', 'kode', 'Kode fra treneren', 'text', 'autocomplete="one-time-code" autocapitalize="characters" spellcheck="false"')}
        ${felt('nybn', 'brukernavn', 'Velg brukernavn', 'text', 'autocomplete="username" autocapitalize="none" spellcheck="false"', '3–30 tegn: små bokstaver, tall, punktum eller bindestrek. For eksempel ola.n')}
        ${felt('nypw', 'passord', 'Velg passord', 'password', 'autocomplete="new-password"', 'Minst 8 tegn.')}
        ${felt('nypw2', 'passord2', 'Gjenta passord', 'password', 'autocomplete="new-password"')}
        ${feil}<button class="knapp primar hel" type="submit">Lag konto</button></form>`,
      '<a class="knapp tekst" href="#/logg-inn">Tilbake til innlogging</a>');
  }
  if (r === 'nytt-passord') {
    return ramme('Nytt passord', 'Be treneren om en kode for nytt passord, og velg et nytt passord her.',
      `<form class="skjema" data-inngang="nytt-passord" novalidate>
        ${felt('pkode', 'kode', 'Kode fra treneren', 'text', 'autocomplete="one-time-code" autocapitalize="characters" spellcheck="false"')}
        ${felt('ppw', 'passord', 'Nytt passord', 'password', 'autocomplete="new-password"', 'Minst 8 tegn.')}
        ${felt('ppw2', 'passord2', 'Gjenta passord', 'password', 'autocomplete="new-password"')}
        ${feil}<button class="knapp primar hel" type="submit">Lagre passord</button></form>`,
      '<a class="knapp tekst" href="#/logg-inn">Tilbake til innlogging</a>');
  }
  return ramme(lag.navn, lag.undertittel,
    `<form class="skjema" data-inngang="logg-inn" novalidate>
      ${felt('bn', 'brukernavn', 'Brukernavn', 'text', 'autocomplete="username" autocapitalize="none" spellcheck="false"')}
      ${felt('pw', 'passord', 'Passord', 'password', 'autocomplete="current-password"')}
      ${feil}<button class="knapp primar hel" type="submit">Logg inn</button></form>`,
    '<a class="knapp tekst" href="#/forste-gang">Første gang? Bruk koden fra treneren</a><a class="knapp tekst" href="#/nytt-passord">Glemt passord?</a>');
}

function sjekkPassord(a, b) {
  if (!a || a.length < 8) throw new Error('Passordet må ha minst 8 tegn.');
  if (a.length > 72) throw new Error('Passordet kan ha maks 72 tegn.');
  if (a !== b) throw new Error('Passordene er ikke like.');
}

/** Sender et innloggingsskjema. Returnerer ruten det skal gås til etterpå. */
export async function sendInngang(hva, d) {
  const kode = String(d.kode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const brukernavn = String(d.brukernavn || '').trim().toLowerCase();
  if (hva === 'logg-inn') {
    if (!brukernavn || !d.passord) throw new Error('Skriv brukernavn og passord.');
    await data.loggInn(brukernavn, d.passord);
    return 'i-dag';
  }
  if (kode.length !== 10) throw new Error('Koden skal ha 10 tegn.');
  if (hva === 'forste-gang') {
    if (!BRUKERNAVN.test(brukernavn)) throw new Error('Brukernavnet må ha 3–30 tegn: små bokstaver, tall, punktum, bindestrek eller understrek.');
    sjekkPassord(d.passord, d.passord2);
    await data.forsteGang({ kode, brukernavn, passord: d.passord });
    return 'utvikling';
  }
  sjekkPassord(d.passord, d.passord2);
  const svar = await data.nyttPassord({ kode, passord: d.passord });
  if (!svar.brukernavn) throw new Error('Passordet er byttet. Logg inn med det nye passordet.');
  return 'i-dag';
}

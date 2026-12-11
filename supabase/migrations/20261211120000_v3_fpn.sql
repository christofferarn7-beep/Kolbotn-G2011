-- 3.0 · migrasjon 4: struktur tilpasset FPN-skjemaet slik laget bruker det
--
-- Kjøres på toppen av de tre migrasjonene før (som ikke endres).
-- Bare struktur her. Selve punkttekstene ligger IKKE i repoet: de kjøres fra en
-- egen seed-fil utenfor repoet (se NYTT_LAG.md). Repoets seed har bare koder og
-- nøytrale plassholdere.
--
-- Punktlista i databasen stemmer allerede med lagets versjon (A 15, B 15, C 13,
-- D 9, E 7), så ingen punkter flyttes, slås sammen eller får ny id.
--
--   1. punkter.kilde: hvor verdien kommer fra. E1 hentes fra belastningsloggen,
--      ikke fra den ukentlige rutinesjekken.
--   2. Rutinesjekk avviser punkter som ikke fylles ut av spilleren (E1).
--   3. fpn_ref for E2–E7 er nå bekreftet: samme nummer som id-en.
--   4. Koblinger: alle B-punkter peker til lagets spillmodell.
--   F1–F6 (hjelpespørsmål til det frie feltet) legges inn av seed-filene som
--   punkter i område F. Område F har type «fritt», så de kan aldri få nivå,
--   prioriteres eller rutinesjekkes (kontrolltriggerne avviser det).

-- 1. kilde --------------------------------------------------------------------
alter table v3.punkter
  add column if not exists kilde text not null default 'spiller'
  check (kilde in ('spiller', 'belastning'));
comment on column v3.punkter.kilde is
  'spiller = spilleren fyller ut. belastning = regnes ut fra belastningen som logges etter økt (E1).';

update v3.punkter set kilde = 'belastning' where id = 'E1' and kilde <> 'belastning';

-- 2. Rutinesjekk bare for rutiner spilleren fyller ut selv --------------------
create or replace function v3_intern.sjekk_rutine()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from v3.punkter p join v3.omrader o on o.kode = p.omrade
                 where p.id = new.punkt_id and o.type = 'rutine') then
    raise exception 'Punktet % er ikke en rutine (område E).', new.punkt_id using errcode = 'P0001';
  end if;
  if exists (select 1 from v3.punkter p where p.id = new.punkt_id and p.kilde <> 'spiller') then
    raise exception 'Punktet % hentes fra belastningsloggen og fylles ikke ut her.', new.punkt_id
      using errcode = 'P0001';
  end if;
  return new;
end
$$;

-- 3. fpn_ref for E ------------------------------------------------------------
update v3.punkter set fpn_ref = id
where omrade = 'E' and fpn_ref is distinct from id;

-- 4. B-punktene peker til spillmodellen ----------------------------------------
-- ref = slug til lagets spillmodell-side. Gjelder punktene som finnes nå; på et
-- tomt prosjekt legger seed-fila inn de samme koblingene etter punktene.
insert into v3.punkt_koblinger (punkt_id, type, ref, notat, sort)
select p.id, 'spillmodell', 'spillmodell', 'Lagets spillmodell', 1
from v3.punkter p
where p.omrade = 'B'
on conflict (punkt_id, type, ref) do nothing;

revoke all on all functions in schema v3_intern from public, anon;
grant execute on all functions in schema v3_intern to authenticated, service_role;

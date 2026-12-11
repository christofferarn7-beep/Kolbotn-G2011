-- 3D-demoene (bot 5, lagappen 3.0): kjegler i øvelsene som manglet dem.
-- Gjelder tabellen public.demos (felles treningsinnhold, ingen persondata). Begge motorene (2.0 og ny) tegner kjeglene.
-- Kan kjøres flere ganger: setter spec.cones til samme verdi hver gang, og bare der demoen finnes.
-- Kjøres IKKE av botene. Bot 0 spør Chris før den kjøres mot den ekte databasen.
-- Koordinater: [x, y] i meter på kartet (x mot høyre, y framover), samme som resten av spesifikasjonen.
-- Triksing: ingen endring i spesifikasjonen. Den nye motoren gir «juggle» en ny animasjon (src/3d/triks.js).
-- Øvelser uten kjegler med vilje: inne-øvelsene på balansebrett, øvelsene på matte (armhevinger, sit-ups,
-- superman, nordic), ettbeins knebøy (benk) og fargerop (ingen 3D-scene).

begin;

update public.demos d
set spec = jsonb_set(d.spec, '{cones}', k.cones, true)
from (values
  ('vendinger', '[{"p":[-3.6,0.7]},{"p":[-3.6,-0.7]},{"p":[1.3,0.7]},{"p":[1.3,-0.7]}]'::jsonb), -- port ved start og ved vendepunktet
  ('foring-finter', '[{"p":[-1.5,-3]},{"p":[12,-3]},{"p":[12,6]},{"p":[-1.5,6]}]'::jsonb), -- hjørnene i føringsfeltet (12–15 m)
  ('veggpasning', '[{"p":[-0.8,-0.6]},{"p":[0.8,-0.6]}]'::jsonb), -- port rett bak der du står (ikke oppå avstandsstreken), 5–6 m fra veggen
  ('stige', '[{"p":[0.3,0.7]},{"p":[0.3,-0.7]},{"p":[6.2,0.7]},{"p":[6.2,-0.7]}]'::jsonb), -- start og slutt på stigen
  ('messi-test', '[{"p":[-0.7,0.7]},{"p":[-0.7,-0.7]},{"p":[3.6,1.9]}]'::jsonb), -- startport og ytterkant av føringsfeltet
  ('sjonglering', '[{"p":[-1.5,-1.5]},{"p":[1.5,-1.5]},{"p":[1.5,1.5]},{"p":[-1.5,1.5]}]'::jsonb), -- rute på 3 × 3 m du skal holde deg inne i
  ('splitthopp', '[{"p":[0,1.2]},{"p":[0,-1.2]}]'::jsonb), -- stasjonen
  ('vertikalhopp', '[{"p":[0,1.2]},{"p":[0,-1.2]}]'::jsonb), -- stasjonen
  ('kneboyhopp', '[{"p":[0,1.2]},{"p":[0,-1.2]}]'::jsonb), -- stasjonen
  ('killer', '[{"p":[0.4,1.3]},{"p":[0.4,-1.3]}]'::jsonb), -- stasjonen
  ('utfall', '[{"p":[0.3,1.6]},{"p":[0.3,-1.6]}]'::jsonb)  -- stasjonen (utenfor utfallet til siden)
) as k(id, cones)
where d.id = k.id;

commit;

-- Kontroll etterpå: alle 3D-demoer med scene skal ha kjegler, unntatt de som er nevnt over.
-- select id, jsonb_array_length(coalesce(spec->'cones', '[]')) as kjegler from public.demos order by id;

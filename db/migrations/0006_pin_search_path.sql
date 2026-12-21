-- Hardening (Supabase advisor 0011): pin search_path on every private function.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'private' loop
    execute format('alter function %s set search_path = pg_catalog, public', f.sig);
  end loop;
end $$;

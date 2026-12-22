-- Datos ficticios para la demo local. Ninguna persona es real. Las universidades son las
-- que la Fundación nombró en el kickoff; carreras, cupos, umbrales y pesos son valores de
-- ejemplo hasta recibir los definitivos. Las fechas son relativas al día de carga.

create function demo.cuil(p_dni text) returns text language plpgsql as $$
declare pre text; d text;
begin
  foreach pre in array array['27','20','23','24'] loop
    for d in select g::text from generate_series(0,9) g loop
      if public.cuil_valido(pre || lpad(p_dni,8,'0') || d) then return pre || lpad(p_dni,8,'0') || d; end if;
    end loop;
  end loop;
end $$;
create function demo.como(p_email text) returns void language sql as
$$ select set_config('request.jwt.claim.sub', coalesce((select id::text from auth.users where email = p_email),''), false) $$;
create function demo.cuenta(p_email text, p_name text, p_role public.rol_usuario, p_uni text default null, p_partner uuid default null) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into auth.users (email, encrypted_password, email_confirmed_at, raw_user_meta_data)
  values (p_email, demo.hash('demo1234'), now(), jsonb_build_object('full_name', p_name));
  update public.users_profiles set role = p_role, university_id = p_uni, partner_id = p_partner where email = p_email returning id into v;
  return v;
end $$;
create function demo.mes(d date) returns text language sql as
$$ select (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from d)::int] || ' ' || extract(year from d)::int $$;

insert into universities (id, name, region, lat, lng, auto_renewal_years, renewal_docs) values
  ('UADE','UADE','BUENOS_AIRES',-34.6170,-58.3816,0,'{CERTIFICADO_REGULAR,ANALITICO_PARCIAL,INGRESOS_ACTUALIZADOS}'),
  ('FAVALORO','Universidad Favaloro','BUENOS_AIRES',-34.6137,-58.3897,2,'{ANALITICO_PARCIAL}'),
  ('UCA','UCA, programa Papa Francisco','BUENOS_AIRES',-34.6145,-58.3655,2,'{ANALITICO_PARCIAL}'),
  ('UCEMA','UCEMA','BUENOS_AIRES',-34.5985,-58.3725,0,'{ANALITICO_PARCIAL}'),
  ('UDESA','Universidad de San Andrés','BUENOS_AIRES',-34.4460,-58.5290,0,'{ANALITICO_PARCIAL}'),
  ('UNSTA','Universidad Santo Tomás de Aquino (Tucumán)','INTERIOR',-26.8303,-65.2038,0,'{ANALITICO_PARCIAL}'),
  ('UCASAL','Universidad Católica de Salta','INTERIOR',-24.7410,-65.3920,0,'{ANALITICO_PARCIAL}'),
  ('UBP','Universidad Blas Pascal (Córdoba)','INTERIOR',-31.3260,-64.2620,0,'{ANALITICO_PARCIAL}');

insert into universities_careers (university_id, university_name, career_name, is_compatible, has_tutor_program)
select u.id, u.name, c.name, c.ok, u.id = 'UADE' from universities u join (values
  ('UADE','Ingeniería en Informática',true),('UADE','Lic. en Gestión de Tecnología de la Información',true),
  ('UADE','Lic. en Inteligencia Artificial y Ciencia de Datos',true),('UADE','Lic. en Administración de Empresas',true),
  ('UADE','Contador Público',true),('UADE','Lic. en Gastronomía',false),
  ('FAVALORO','Medicina',true),('FAVALORO','Lic. en Enfermería',true),('FAVALORO','Ingeniería Biomédica',true),('FAVALORO','Lic. en Nutrición',false),
  ('UCA','Abogacía',true),('UCA','Lic. en Psicología',true),('UCA','Contador Público',true),
  ('UCEMA','Lic. en Economía',true),('UCEMA','Lic. en Dirección de Empresas',true),
  ('UDESA','Lic. en Administración de Empresas',true),('UDESA','Lic. en Ciencias de la Educación',true),
  ('UNSTA','Abogacía',true),('UNSTA','Lic. en Psicología',true),('UNSTA','Contador Público',true),
  ('UCASAL','Abogacía',true),('UCASAL','Ingeniería en Informática',true),
  ('UBP','Lic. en Informática',true),('UBP','Contador Público',true)) c(uni,name,ok) on c.uni = u.id;

insert into localities values
 ('caba-centro','CABA, Monserrat','CABA Sur',-34.6120,-58.3800),('caba-barracas','CABA, Barracas','CABA Sur',-34.6450,-58.3830),
 ('caba-lugano','CABA, Villa Lugano','CABA Sur',-34.6780,-58.4750),('caba-soldati','CABA, Villa Soldati','CABA Sur',-34.6640,-58.4430),
 ('caba-flores','CABA, Flores','CABA Oeste',-34.6300,-58.4640),('caba-liniers','CABA, Liniers','CABA Oeste',-34.6420,-58.5200),
 ('caba-retiro','CABA, Retiro','CABA Norte',-34.5890,-58.3780),('avellaneda','Avellaneda','GBA Sur',-34.6620,-58.3650),
 ('lanus','Lanús','GBA Sur',-34.7070,-58.3920),('lomas','Lomas de Zamora','GBA Sur',-34.7600,-58.4040),
 ('quilmes','Quilmes','GBA Sur',-34.7200,-58.2540),('varela','Florencio Varela','GBA Sur',-34.8050,-58.2760),
 ('brown','Almirante Brown','GBA Sur',-34.8000,-58.3940),('echeverria','Esteban Echeverría','GBA Sur',-34.8160,-58.4670),
 ('ezeiza','Ezeiza','GBA Sur',-34.8540,-58.5230),('matanza','La Matanza, San Justo','GBA Oeste',-34.6860,-58.5590),
 ('laferrere','La Matanza, Laferrere','GBA Oeste',-34.7480,-58.5920),('moron','Morón','GBA Oeste',-34.6530,-58.6200),
 ('merlo','Merlo','GBA Oeste',-34.6650,-58.7280),('moreno','Moreno','GBA Oeste',-34.6500,-58.7900),
 ('sanmartin','San Martín','GBA Norte',-34.5740,-58.5370),('tigre','Tigre','GBA Norte',-34.4260,-58.5800),
 ('sanfernando','San Fernando, Virreyes','GBA Norte',-34.4560,-58.5760),('sanisidro','San Isidro','GBA Norte',-34.4710,-58.5280),
 ('jcpaz','José C. Paz','GBA Norte',-34.5150,-58.7680),('pilar','Pilar','GBA Norte',-34.4590,-58.9140),
 ('laplata','La Plata','Fuera de AMBA',-34.9210,-57.9540),('rosario','Rosario','Fuera de AMBA',-32.9470,-60.6390),
 ('mardelplata','Mar del Plata','Fuera de AMBA',-38.0050,-57.5430),
 ('tucuman-capital','San Miguel de Tucumán','Tucumán',-26.8241,-65.2226),('yerba-buena','Yerba Buena','Tucumán',-26.8167,-65.3167),
 ('tafi-viejo','Tafí Viejo','Tucumán',-26.7320,-65.2590),('banda-rio-sali','Banda del Río Salí','Tucumán',-26.8500,-65.1670),
 ('salta-capital','Salta','Salta',-24.7859,-65.4117),('cordoba-capital','Córdoba','Córdoba',-31.4201,-64.1888);

insert into settings values
 ('umbrales_renovacion','{"promedio_minimo":6,"asistencia_minima":75,"materias_anuales":10,"margen_critico_pct":70,"caida_promedio":1,"integracion_minima":2}','Umbrales del semáforo y de la renovación'),
 ('matriz_socioambiental','{"peso_ingresos":40,"peso_vivienda":25,"peso_familia":20,"peso_gastos":15,"corte_becable":60,"corte_duda":40,"tolerancia_pct":15}','Pesos y cortes de la evaluación socioambiental'),
 ('test_lectura', jsonb_build_object('texto',
 'En muchos barrios, la biblioteca popular nació antes que el asfalto. La levantaron vecinas y vecinos que juntaban libros usados y abrían la puerta por la tarde, cuando terminaban de trabajar. Al principio no buscaban formar lectores: querían un lugar tranquilo donde los chicos hicieran la tarea.

Con los años, varias de esas bibliotecas cambiaron de función. Donde había dos mesas ahora hay conexión a internet, apoyo para el ingreso a la universidad y talleres de oficios. Algunos vecinos lamentan el cambio y dicen que ya nadie va a leer. Sin embargo, los registros de préstamos muestran otra cosa: en las bibliotecas que sumaron actividades, los préstamos crecieron, mientras que en las que solo conservaron los estantes se redujeron.

La explicación no parece estar en los libros, sino en la costumbre de entrar. Quien cruza la puerta por un trámite o una clase descubre el estante; quien nunca la cruza, no. Por eso, discutir si la biblioteca debe prestar libros o dar cursos es plantear mal el problema.'),
 'Texto del test de lectocomprensión');

insert into test_questions (kind, position, prompt, options, correct) values
 ('LECTOCOMPRENSION',1,'¿Cuál era el objetivo inicial de quienes abrieron esas bibliotecas?','["Formar lectores","Ofrecer un lugar tranquilo para hacer la tarea","Dar talleres de oficios","Conseguir el asfalto del barrio"]',1),
 ('LECTOCOMPRENSION',2,'¿Qué muestran los registros de préstamos?','["Que ya nadie lee","Que bajaron en todas las bibliotecas","Que crecieron donde se sumaron actividades","Que no cambiaron"]',2),
 ('LECTOCOMPRENSION',3,'En el segundo párrafo, "sin embargo" sirve para…','["Agregar un ejemplo","Oponer un dato a una opinión","Cerrar el texto","Explicar una causa"]',1),
 ('LECTOCOMPRENSION',4,'Según el texto, ¿por qué crecen los préstamos?','["Porque hay más libros nuevos","Porque la gente adquiere la costumbre de entrar","Porque los cursos son obligatorios","Porque hay internet"]',1),
 ('LECTOCOMPRENSION',5,'¿Qué piensa el autor de elegir entre prestar libros o dar cursos?','["Que hay que elegir los libros","Que hay que elegir los cursos","Que es una falsa oposición","Que lo tiene que decidir cada barrio"]',2),
 ('LECTOCOMPRENSION',6,'¿Cuál es el mejor título para el texto?','["Historia del asfalto","La puerta de la biblioteca","Cómo organizar un taller","El fin de la lectura"]',1);

insert into preparation_materials values
 ('mate-uade','UADE','Matemática','Funciones y ecuaciones','Repasá la función lineal (y = mx + b), donde m es la pendiente y b la ordenada al origen. Para una cuadrática, las raíces salen de x = (-b ± √(b² - 4ac)) / 2a.

Antes del simulacro, resolvé: 2x + 6 = 14; x² - 5x + 6 = 0; y encontrá la recta que pasa por (0, 1) y (2, 5).',20),
 ('logica-uade','UADE','Razonamiento lógico','Condicionales y negación','Un condicional "si A, entonces B" solo es falso cuando A es verdadero y B es falso. Su contrarrecíproco, "si no B, entonces no A", siempre es equivalente. La recíproca, "si B, entonces A", no lo es.',null),
 ('bio-fav','FAVALORO','Biología','La célula','Las células eucariotas tienen núcleo; las procariotas no. La mitocondria obtiene energía por respiración celular y el ribosoma sintetiza proteínas. La membrana plasmática regula qué entra y qué sale.',15),
 ('lectura',null,'Lectura y escritura','Cómo encontrar la tesis de un texto','Primero buscá la pregunta que el texto intenta responder. Después separá opiniones de datos. Los conectores como "sin embargo" o "por eso" te muestran cómo se enlazan las ideas.',null);
insert into test_questions (kind, position, prompt, options, correct) values
 ('mate-uade',1,'¿Cuál es la solución de 2x + 6 = 14?','["2","4","7","10"]',1),
 ('mate-uade',2,'Las raíces de x² - 5x + 6 = 0 son…','["1 y 6","-2 y -3","2 y 3","0 y 5"]',2),
 ('mate-uade',3,'La pendiente de la recta que pasa por (0, 1) y (2, 5) es…','["1","2","4","5"]',1),
 ('mate-uade',4,'Si f(x) = 3x - 2, entonces f(4) es…','["10","12","14","5"]',0),
 ('bio-fav',1,'¿Qué orgánulo obtiene energía por respiración celular?','["Ribosoma","Mitocondria","Núcleo","Lisosoma"]',1),
 ('bio-fav',2,'Una célula procariota se reconoce porque…','["No tiene núcleo","No tiene membrana","Es más grande","No tiene ADN"]',0),
 ('bio-fav',3,'Los ribosomas se ocupan de…','["Digerir","Sintetizar proteínas","Almacenar agua","Dividir la célula"]',1);

-- Requisitos base del kickoff: menor de 21, argentino o naturalizado, sin sanciones, sin adeudar
-- materias. Cada universidad agrega los suyos (UCA y UNSTA no piden promedio mínimo en este ejemplo).
insert into convocations (year, university_id, max_applicants, scholarship_quota, open_at, close_at, rules_json)
select extract(year from current_date + 120)::int, v.u, v.m, v.q, current_date - 40, current_date + 90,
 jsonb_strip_nulls(jsonb_build_object('edad_min',16,'edad_max',20,'requiere_argentino',true,'promedio_min',v.p,'ingreso_per_capita_max',600000,
   'radio_km',v.r,'test_minutos',15,'test_corte',50,'test_taller',80))
from (values ('UADE',200,50,7,40),('FAVALORO',120,35,7,40),('UCA',160,40,null,40),('UNSTA',600,100,null,60)) v(u,m,q,p,r);
insert into convocation_private select id, 'https://chat.whatsapp.com/ejemplo-' || lower(university_id) from convocations;

insert into info_sessions (convocation_id, starts_at, place, capacity)
select c.id, date_trunc('day', now()) + s.d, s.p, s.n from convocations c,
 (values (interval '5 days 21 hours','Sede de la universidad, aula magna',60),(interval '12 days 13 hours','Fundación San Lucas, salón principal',35),
         (interval '20 days 22 hours','Encuentro virtual, con acreditación por código',100)) s(d,p,n);

insert into followup_periods (id, name, kind, applies_to, opens_at, due_at, cycle_progress_pct)
select 'P' || to_char(d.due,'YYYYMMDD'), d.n || demo.mes(d.due), d.k, 'TODAS', d.due - 40, d.due, d.pct
from (values (current_date - 80,'BIMESTRAL','Reporte de ',50),(current_date - 18,'BIMESTRAL','Reporte de ',75),
             (current_date + 14,'CUATRIMESTRAL','Cierre de cuatrimestre, ',100)) d(due,k,n,pct);

insert into partner_schools (name, kind, zone, contact_email, visit_dates, reminder_sent_at)
select s.n, s.k, s.z, s.e, array[current_date + s.d], case when s.r then now() - interval '9 days' end from (values
 ('Escuela Técnica N.º 7 (ejemplo)','COLEGIO','GBA Sur','direccion@tecnica7.test',85,true),
 ('Instituto San José Obrero (ejemplo)','COLEGIO','CABA Sur','secretaria@sanjose.test',92,true),
 ('Colegio Nuestra Señora del Valle (ejemplo)','COLEGIO','GBA Norte','contacto@delvalle.test',99,false),
 ('Vicaría de Educación (ejemplo)','VICARIA','CABA','becas@vicaria.test',104,false),
 ('Centro comunitario Santa Rosa (ejemplo)','OTRO','GBA Oeste','hola@santarosa.test',110,false)) s(n,k,z,e,d,r);

insert into program_phases (name, starts_at, ends_at, progress)
select v.n, current_date + v.a, current_date + v.b, v.p from (values
 ('Difusión en escuelas aliadas',-70,-10,100),('Convocatoria abierta',-40,90,35),('Charlas informativas',5,75,0),
 ('Evaluación socioambiental',-5,110,15),('Exámenes de ingreso',45,130,0),('Cierre cuatrimestral y renovaciones',-18,40,20)) v(n,a,b,p);
insert into tasks (title, assignee, due_at, priority, done) select v.t, v.a, current_date + v.d, v.p, v.x from (values
 ('Confirmar aula magna para la primera charla','Coordinación',2,'ALTA',false),('Pedir informes Nosis pendientes','Equipo socioambiental',4,'ALTA',false),
 ('Llamar a los aliados sin recordatorio','Difusión',9,'MEDIA',false),('Revisar umbrales de renovación con UADE','Coordinación',-3,'MEDIA',false),
 ('Capacitar voluntarios de campo','Equipo socioambiental',-12,'MEDIA',true)) v(t,a,d,p,x);

-- Cuentas de demo, todas con la clave demo1234
select demo.cuenta('fundacion@demo.test','Clara Benítez','ADMIN_FUNDACION'),
       demo.cuenta('tutor@demo.test','Hernán Oliva','TUTOR_UADE'),
       demo.cuenta('pastoral@demo.test','Rocío Paz','VOLUNTARIO_PASTORAL'),
       demo.cuenta('pastoral2@demo.test','Iván Sosa','VOLUNTARIO_PASTORAL'),
       demo.cuenta('campo@demo.test','Marta Quiroga','VOLUNTARIO_CAMPO'),
       demo.cuenta('campo2@demo.test','Diego Ferro','VOLUNTARIO_CAMPO'),
       demo.cuenta('uade@demo.test','Paula Rinaldi','REFERENTE_UNIVERSITARIO','UADE'),
       demo.cuenta('favaloro@demo.test','Andrés Luna','REFERENTE_UNIVERSITARIO','FAVALORO'),
       demo.cuenta('aliado@demo.test','Sergio Maidana','ALIADO_ESTRATEGICO',null,(select id from partner_schools where name like 'Escuela Técnica%'));

-- Marcas para repartir en el tiempo lo que esta carga hace de una sola vez (ver «Fechas creíbles», al final).
create table demo.tandas (desde bigint not null, grupo text not null);
insert into demo.tandas select coalesce(max(id),0), 'IMPORT' from audit_logs;

-- Becados: entran por el mismo importador de planilla histórica que usará la Fundación.
do $$
declare res jsonb; r record; p1 text; p2 text; v_s uuid;
begin
  perform demo.como('fundacion@demo.test');
  select importar_becados(jsonb_agg(jsonb_build_object('nombre',v.n,'dni',(41000000+v.i*137911)::text,'cuil',demo.cuil((41000000+v.i*137911)::text),
    'email', case v.i when 1 then 'becado@demo.test' else 'becado'||v.i||'@demo.test' end,'telefono','11 5555-' || lpad((1000+v.i)::text,4,'0'),
    'domicilio','Calle '||(100+v.i),'localidad',v.loc,'escuela',v.esc,'universidad',v.u,'carrera',v.c,'cohorte',(extract(year from current_date)::int - v.a + 1)::text,
    'anio_cursada',v.a::text,'porcentaje',v.pct::text,'promedio',v.g::text,'materias_total',(v.a*8-3)::text,'materias_cuatrimestre','4','regular','si',
    'historial', case v.i when 9 then 'Renovada con condición en su 2.º año: recuperó dos materias en verano.' end,
    'apoyo_psicosocial', case when v.i = 16 then 'si' else 'no' end,
    'tutor_email',case when v.u='UADE' then 'tutor@demo.test' end,'voluntario_email',case when v.i%2=1 then 'pastoral@demo.test' else 'pastoral2@demo.test' end) order by v.i)) into res
  from (values
   (1,'Lucía Fernández','UADE','Ingeniería en Informática',2,7.8,150,'Lanús','Escuela Técnica N.º 7 (ejemplo)'),
   (2,'Tomás Aguirre','UADE','Ingeniería en Informática',2,6.9,100,'Quilmes','Escuela Técnica N.º 7 (ejemplo)'),
   (3,'Camila Ríos','UADE','Contador Público',3,8.1,150,'CABA, Barracas','Instituto San José Obrero (ejemplo)'),
   (4,'Bruno Medina','UADE','Lic. en Administración de Empresas',1,7.2,100,'Avellaneda','Instituto San José Obrero (ejemplo)'),
   (5,'Sofía Cabrera','UADE','Lic. en Inteligencia Artificial y Ciencia de Datos',1,8.6,150,'San Fernando, Virreyes','Colegio Nuestra Señora del Valle (ejemplo)'),
   (6,'Joaquín Vera','UADE','Ingeniería en Informática',3,5.4,100,'La Matanza, Laferrere','EEM N.º 12 (ejemplo)'),
   (7,'Milagros Acosta','UADE','Lic. en Gestión de Tecnología de la Información',2,7.5,100,'Lomas de Zamora','Escuela Técnica N.º 7 (ejemplo)'),
   (8,'Franco Silva','UADE','Contador Público',2,6.4,100,'Morón','EEM N.º 12 (ejemplo)'),
   (9,'Abril Domínguez','UADE','Lic. en Administración de Empresas',4,8.3,150,'CABA, Villa Lugano','Instituto San José Obrero (ejemplo)'),
   (10,'Nahuel Ponce','UADE','Ingeniería en Informática',1,6.8,100,'Florencio Varela','Escuela Técnica N.º 7 (ejemplo)'),
   (11,'Valeria Montes','UADE','Lic. en Gestión de Tecnología de la Información',3,7.7,100,'Tigre','Colegio Nuestra Señora del Valle (ejemplo)'),
   (12,'Matías Rojas','UADE','Contador Público',1,7.0,100,'Merlo','EEM N.º 12 (ejemplo)'),
   (13,'Julián Herrera','FAVALORO','Medicina',2,7.4,100,'CABA, Villa Soldati','Instituto San José Obrero (ejemplo)'),
   (14,'Agustina Peralta','FAVALORO','Lic. en Enfermería',3,8.0,100,'Almirante Brown','Escuela Técnica N.º 7 (ejemplo)'),
   (15,'Ezequiel Duarte','FAVALORO','Ingeniería Biomédica',1,6.6,100,'San Martín','Colegio Nuestra Señora del Valle (ejemplo)'),
   (16,'Florencia Godoy','FAVALORO','Medicina',3,7.9,100,'CABA, Flores','Instituto San José Obrero (ejemplo)'),
   (17,'Ramiro Ledesma','FAVALORO','Lic. en Enfermería',1,6.2,100,'Moreno','EEM N.º 12 (ejemplo)'),
   (18,'Carolina Sala','UCA','Lic. en Psicología',2,8.4,100,'CABA, Barracas','Instituto San José Obrero (ejemplo)'),
   (19,'Lautaro Benítez','UCA','Abogacía',2,7.1,100,'Lanús','Escuela Técnica N.º 7 (ejemplo)'),
   (20,'Micaela Torres','UCA','Lic. en Psicología',4,8.8,100,'Avellaneda','Instituto San José Obrero (ejemplo)'),
   (21,'Gonzalo Paz','UCA','Contador Público',1,7.3,100,'Quilmes','Escuela Técnica N.º 7 (ejemplo)'),
   (22,'Luciana Robles','UNSTA','Abogacía',1,8.2,100,'San Miguel de Tucumán','Colegio del Norte (ejemplo)'),
   (23,'Benjamín Sotelo','UNSTA','Contador Público',2,6.7,100,'Tafí Viejo','Colegio del Norte (ejemplo)'),
   (24,'Antonella Ruiz','UNSTA','Lic. en Psicología',1,7.6,100,'Yerba Buena','Colegio del Norte (ejemplo)')) v(i,n,u,c,a,g,pct,loc,esc);
  if exists (select from jsonb_array_elements(res) x where not (x->>'ok')::boolean) then raise exception 'Seed: %', res; end if;
  update scholarships set created_at = now() - interval '300 days';

  select id into p1 from followup_periods order by due_at limit 1;
  select id into p2 from followup_periods order by due_at offset 1 limit 1;
  -- mientras se cargan los reportes en orden, el segundo período todavía «no venció»: si no, cada becado
  -- pasaría por un atraso que en la historia real nunca existió
  perform set_config('session_replication_role','replica',true);
  update followup_periods set due_at = current_date + 1 where id = p2;
  perform set_config('session_replication_role','origin',true);
  for r in select s.*, p.email, row_number() over (order by p.dni) i from scholarships s join users_profiles p on p.id = s.scholar_id order by p.dni loop
    insert into demo.tandas select max(id), 'BECADO' from audit_logs;
    insert into auth.users (email, encrypted_password, email_confirmed_at) values (r.email, demo.hash('demo1234'), now());
    perform demo.como(r.email);
    perform enviar_reporte(p1, jsonb_build_object('attendance_pct',90,'study_groups',true,'gpa_partial',case r.i when 10 then 8.2 else r.gpa end,
      'subjects_in_progress',5,'subjects_passed',case r.i when 6 then 2 else 5 end,'finals_taken',2,'finals_passed',2,
      'academic_self_rating',4,'social_inclusion_json','{"integracion":4,"animo":4}'::jsonb));
    if r.i not in (4, 19) then
      perform enviar_reporte(p2, jsonb_build_object('attendance_pct', case r.i when 8 then 68 when 15 then 70 else 88 end,'study_groups', r.i <> 17,
        'gpa_partial', r.gpa,'subjects_in_progress', case r.i when 6 then 2 when 8 then 3 else 5 end,'subjects_passed', case r.i when 6 then 2 when 8 then 3 else 5 end,
        'finals_taken',3,'finals_passed', case r.i when 6 then 1 else 3 end,'academic_self_rating', case r.i when 6 then 2 else 4 end,
        'social_inclusion_json', jsonb_build_object('integracion', case when r.i in (16,23) then 2 else 4 end,'animo', case r.i when 16 then 2 else 4 end),
        'socio_change', case r.i when 13 then 'PERDIDA_INGRESOS' else 'SIN_CAMBIOS' end,
        'difficulties', case r.i when 6 then 'Trabajo de noche y me cuesta llegar a las cursadas.' when 13 then 'Mi mamá se quedó sin trabajo.'
                                    when 23 then 'Me cuesta armar grupo, viajo dos horas y me vuelvo apenas termina la clase.' end,
        'psychosocial_flag', r.i = 16));
    end if;
    if r.tutor_id is not null then
      perform demo.como('tutor@demo.test');
      perform enviar_ficha_tutor(r.id, p1, '{"academic_rating":4,"attendance_rating":5,"participation_rating":4}');
      if r.i <> 12 then perform enviar_ficha_tutor(r.id, p2, jsonb_build_object('academic_rating',case when r.i in (6,7) then 2 else 4 end,'attendance_rating',4,
        'participation_rating',case r.i when 6 then 2 else 4 end,'dropout_risk_flag', r.i = 6,
        'observations', case r.i when 6 then 'Faltó a los dos parciales y no respondió los mensajes.' when 7 then 'Participa, pero no alcanza los objetivos de la cursada.' end)); end if;
    end if;
  end loop;
  insert into demo.tandas select max(id), 'CIERRE' from audit_logs;
  perform set_config('session_replication_role','replica',true);
  update followup_periods set due_at = current_date - 18 where id = p2;
  perform set_config('session_replication_role','origin',true);
  perform demo.como('fundacion@demo.test');
  perform verificar_atrasos();      -- ahora sí: quienes no entregaron el segundo reporte quedan con el atraso
  perform demo.como('pastoral@demo.test');
  select s.id into v_s from scholarships s join users_profiles p on p.id = s.scholar_id where p.email = 'becado@demo.test';
  perform registrar_intervencion(v_s,'ENTREVISTA','Está contenta con el grupo de estudio. Le preocupa organizar los finales de diciembre.',false,current_date - 30);
  select s.id into v_s from scholarships s join users_profiles p on p.id = s.scholar_id where p.email = 'becado13@demo.test';
  perform registrar_intervencion(v_s,'LLAMADO','Hablamos sobre la situación en su casa. Acordamos vernos la semana próxima.',false,current_date - 6);
  -- avisos transitorios que generó la carga en orden cronológico
  delete from notifications n where body like 'No entregó el reporte%' and not exists (
    select from risk_alerts a join scholarships s on s.id = a.entity_id join users_profiles p on p.id = s.scholar_id
    where a.rule = 'REPORTE_ATRASADO' and a.resolved_at is null and n.title like p.full_name || '%');
  -- un egreso y una baja del historial
  perform demo.como('');
  update scholarships set status = 'EGRESADO' where scholar_id = (select id from users_profiles where email = 'becado20@demo.test');
  update scholarships set status = 'BAJA_ABANDONO' where scholar_id = (select id from users_profiles where email = 'becado17@demo.test');
end $$;

-- Aspirantes en distintas etapas: recorren las mismas funciones que usa la aplicación.
do $$
declare v record; v_app uuid; c convocations; v_car uuid; q jsonb; s uuid; tk text; d record; c1 uuid; c2 uuid; v_aliado uuid; v_mail text;
begin
  select id into c1 from users_profiles where email = 'campo@demo.test';
  select id into c2 from users_profiles where email = 'campo2@demo.test';
  select id into v_aliado from partner_schools where name like 'Escuela Técnica%';
  for v in select * from (values
    -- i, nombre, univ, carrera, localidad, promedio, integrantes, ingreso, edad, secundario, aciertos, etapa
    (1,'Martina Suárez','UADE','Ingeniería en Informática','lomas',8.4,5,1250000,18,'CURSANDO',6,'PRE'),
    (2,'Gonzalo Ibarra','UADE','Contador Público','quilmes',7.8,4,900000,19,'EGRESADO',4,'CHARLA'),
    (3,'Daniela Ortiz','UADE','Lic. en Administración de Empresas','caba-lugano',9.1,6,1100000,18,'CURSANDO',6,'ASISTIO'),
    (4,'Kevin Maldonado','UADE','Ingeniería en Informática','laferrere',8.0,5,820000,20,'EGRESADO',5,'VISITA'),
    (5,'Rocío Villalba','UADE','Lic. en Gestión de Tecnología de la Información','lanus',8.8,4,700000,18,'CURSANDO',6,'VISITADO'),
    (6,'Emanuel Cáceres','UADE','Contador Público','varela',7.5,3,950000,20,'EGRESADO',5,'VISITADO'),
    (7,'Zoe Navarro','UADE','Ingeniería en Informática','avellaneda',9.4,6,980000,18,'CURSANDO',6,'INGRESO'),
    (8,'Alan Correa','UADE','Lic. en Inteligencia Artificial y Ciencia de Datos','moron',8.2,5,890000,19,'EGRESADO',5,'INGRESO'),
    (9,'Priscila Vega','FAVALORO','Lic. en Enfermería','caba-soldati',8.7,7,1300000,19,'EGRESADO',6,'INGRESO'),
    (10,'Leandro Arce','UADE','Lic. en Gastronomía','lanus',8.0,4,800000,18,'CURSANDO',6,'ENVIADA'),
    (11,'Melany Funes','UADE','Ingeniería en Informática','rosario',9.0,4,800000,18,'CURSANDO',6,'ENVIADA'),
    (12,'Santiago Bravo','FAVALORO','Medicina','moreno',6.1,4,700000,18,'CURSANDO',5,'ENVIADA'),
    (13,'Ailén Romero','UADE','Contador Público','merlo',7.9,3,2700000,18,'CURSANDO',5,'ENVIADA'),
    (14,'Thiago Leiva','UADE','Ingeniería en Informática','matanza',7.6,5,900000,18,'CURSANDO',2,'ENVIADA'),
    (15,'Brisa Coronel','UADE','Ingeniería en Informática','brown',7.6,5,900000,18,'CURSANDO',0,'CURSO'),
    (16,'Ulises Farías','UCA','Abogacía','caba-flores',8.3,4,850000,23,'EGRESADO',6,'ENVIADA'),
    (17,'Morena Gauna','UNSTA','Lic. en Psicología','tucuman-capital',7.2,5,780000,19,'ADEUDA_MATERIAS',5,'ENVIADA'),
    (18,'Tobías Luna','UNSTA','Abogacía','tafi-viejo',8.1,6,900000,18,'CURSANDO',6,'PRE')
  ) x(i,n,u,c,l,g,h,inc,age,sec,ok,e) loop
    insert into demo.tandas select max(id), 'ASPIRANTE' from audit_logs;
    v_mail := case v.i when 1 then 'postulante@demo.test' else 'postulante'||v.i||'@demo.test' end;
    perform demo.cuenta(v_mail, v.n, 'POSTULANTE');
    perform demo.como(v_mail);
    select * into c from convocations where university_id = v.u;
    select id into v_car from universities_careers where university_id = v.u and career_name = v.c;
    v_app := iniciar_postulacion(c.id, v_car, case v.i % 3 when 1 then 'ALIADO' when 2 then 'REDES' else 'BOCA_A_BOCA' end, case when v.i % 3 = 1 then v_aliado end);
    perform guardar_postulacion('personal', jsonb_build_object('dni',(46000000+v.i*91733)::text,'cuil',demo.cuil((46000000+v.i*91733)::text),'phone','11 4444-'||(2000+v.i),
      'birth_date',(current_date - make_interval(years => v.age, days => 60))::date,'nationality','ARGENTINA','address','Pasaje '||(200+v.i),'locality_id',v.l));
    continue when v.e = 'CURSO';
    perform guardar_postulacion('educacion', jsonb_build_object('school', case when v.i % 3 = 1 then 'Escuela Técnica N.º 7 (ejemplo)' else 'EEM N.º 12 (ejemplo)' end,
      'average',v.g,'sanctions',false,'secondary_status',v.sec));
    perform guardar_postulacion('socioeconomico', jsonb_build_object('household_size',v.h,'income',v.inc,'expenses',round(v.inc*0.85),'employment','INFORMAL','works',false,
      'members', jsonb_build_array(jsonb_build_object('relation','Madre','age',44,'occupation','Empleada de casas particulares','income',round(v.inc*0.6),'cuil',demo.cuil((23000000+v.i*4177)::text)),
                                   jsonb_build_object('relation','Padre','age',47,'occupation','Changas','income',round(v.inc*0.4),'cuil',''))));
    perform iniciar_test();
    select jsonb_object_agg(id, case when position <= v.ok then correct else (correct+1)%4 end) into q from test_questions where kind='LECTOCOMPRENSION';
    perform enviar_test(q);
    perform enviar_postulacion(true);
    continue when v.e in ('ENVIADA','PRE');
    select id into s from info_sessions where convocation_id = c.id order by starts_at limit 1;
    perform reservar_charla(s);
    for d in select id, doc_type from documents where owner_id = v_app loop
      perform registrar_documento(d.id, auth.uid()::text || '/' || d.id, lower(d.doc_type) || '.pdf');
    end loop;
    insert into demo.files select storage_path, auth.uid(), 'data:text/plain;charset=utf-8,Documento%20de%20ejemplo%20para%20la%20demo' from documents where owner_id = v_app;
    perform demo.como('fundacion@demo.test');
    for d in select id, doc_type from documents where owner_id = v_app loop
      if v.i = 2 and d.doc_type = 'BOLETIN' then perform revisar_documento(d.id, false, 'La foto está cortada. Subí las dos carillas del boletín.');
      elsif v.i <> 2 and not (v.i = 3 and d.doc_type = 'COMPROBANTE_INGRESOS') then perform revisar_documento(d.id, true, null); end if;
    end loop;
    continue when v.e = 'CHARLA';
    select qr_token into tk from info_sessions_attendance where application_id = v_app;
    perform acreditar(tk);
    continue when v.e = 'ASISTIO';
    perform cargar_nosis(jsonb_build_array(jsonb_build_object('cuil',demo.cuil((46000000+v.i*91733)::text),'ingresos','0','situacion','Sin antecedentes','bienes','Sin bienes registrados'),
      jsonb_build_object('cuil',demo.cuil((23000000+v.i*4177)::text),'ingresos',(case v.i when 6 then 1650000 else round(v.inc*1.05) end)::text,'situacion','1 (normal)',
        'bienes',case v.i when 6 then 'Un automotor 2021' else 'Sin bienes registrados' end)));
    perform asignar_dupla(v_app, c1, c2, current_date + 3);
    continue when v.e = 'VISITA';
    perform demo.como('campo@demo.test');
    perform enviar_visita(v_app, jsonb_build_object('housing',case v.i when 6 then 'PROPIA' when 5 then 'ALQUILADA' else 'PRECARIA' end,'rooms',2,'household_size',v.h,
      'dependents',greatest(1,v.h-2),'income',v.inc,'expenses',round(v.inc*0.9),'works',v.i = 6,'can_sustain',v.i <> 6,
      'recommendation',case v.i when 6 then 'EN_DUDA' else 'BECABLE' end,
      'opinion',case v.i when 6 then 'Mencionan un segundo ingreso que no figura en la declaración. Conviene pedir comprobantes antes de decidir.'
                else 'La familia recibió a la dupla y mostró los comprobantes. Hay acompañamiento para que estudie sin trabajar.' end,
      'observations','Vivienda de dos ambientes, el aspirante comparte habitación con dos hermanos.'));
    continue when v.e = 'VISITADO';
    perform demo.como('fundacion@demo.test');
    perform dictaminar(v_app, 'BECABLE', 'Situación verificada en la visita.');
    perform derivar_a_universidad(v_app);
    perform demo.como(case v.u when 'UADE' then 'uade@demo.test' else 'favaloro@demo.test' end);
    perform marcar_checklist_universidad(v_app, jsonb_build_object('inscripcion',true,'documentacion',true,'titulo',v.i <> 8,'carta',v.i = 7,'tramite','T-' || (51000+v.i)),
      case when v.i <> 7 then 'Falta la carta de recomendación de la escuela.' end);
  end loop;
  perform demo.como('');
end $$;
select set_config('request.jwt.claim.sub','',false);

---------------------------------------------------------------- Fechas creíbles
-- Todo lo anterior se cargó «ahora». Para que el legajo y la auditoría se lean como una historia
-- real, cada movimiento se lleva a una fecha coherente: la importación hace 300 días, cada reporte
-- y cada ficha cerca del vencimiento de su período, y la convocatoria repartida en los últimos
-- 38 días, siempre en horario diurno de Argentina. Solo vale para esta carga de demo: se hace sin
-- disparadores porque en el sistema real la auditoría no se puede tocar.
set session_replication_role = replica;
do $$
declare t record; v_charla timestamptz;
  v_hoy timestamptz := date_trunc('day', now(), 'UTC') + interval '12 hours';   -- las 9 de la mañana en Argentina
  v_cierre timestamptz := (select due_at + 1 from followup_periods order by due_at offset 1 limit 1)::timestamp at time zone 'UTC' + interval '12 hours';
begin
  create temp table _f on commit drop as
  select l.id, l.entity, l.entity_id, l.action, (l.entity = 'info_sessions_attendance' and l.action = 'UPDATE' and l.diff_json ? 'attended') acredita,
    coalesce((select m.grupo from demo.tandas m where m.desde < l.id order by m.desde desc limit 1), 'IMPORT') grupo,
    (select count(*) from demo.tandas m where m.desde < l.id) tanda, null::timestamptz ts
  from audit_logs l;

  -- becados: cada movimiento queda pegado al reporte o a la ficha que lo originó
  update _f f set ts = q.ts from (
    select f.id, a.d + interval '12 hours' + (abs(hashtext(a.entity_id)) % 540) * interval '1 minute' + (f.id - a.id) * interval '1 second' ts
    from _f f cross join lateral (
      select x.id, x.entity_id, (case x.entity
          when 'scholar_followups' then (select p.due_at - (1 + abs(hashtext(s.id::text)) % 12) from scholar_followups s join followup_periods p on p.id = s.period where s.id::text = x.entity_id)
          else (select p.due_at + abs(hashtext(e.id::text)) % 5 from tutor_evaluations e join followup_periods p on p.id = e.period where e.id::text = x.entity_id) end)::timestamp at time zone 'UTC' d
      from _f x where x.tanda = f.tanda and x.id <= f.id and x.action = 'INSERT' and x.entity in ('scholar_followups','tutor_evaluations')
      order by x.id desc limit 1) a
    where f.grupo = 'BECADO') q where q.id = f.id;
  update _f f set ts = (select min(x.ts) from _f x where x.tanda = f.tanda) - interval '1 day' where f.ts is null and f.grupo = 'BECADO';
  update _f f set ts = v_cierre + (f.id - (select min(id) from _f where grupo = 'CIERRE')) * interval '1 minute' where f.grupo = 'CIERRE';

  -- aspirantes: el primer paso de todos, después el segundo, y así; quien llegó más lejos tiene movimientos más recientes
  update _f f set ts = v_hoy - interval '38 days' + floor(o.x * 37) * interval '1 day' + (o.x * 37 - floor(o.x * 37)) * interval '10 hours'
  from (select id, row_number() over (order by paso, id)::numeric / (count(*) over () + 1) x
        from (select id, row_number() over (partition by tanda order by id) paso from _f where grupo = 'ASPIRANTE') s) o where o.id = f.id;
  -- la charla a la que asistieron fue la tarde anterior al primer movimiento posterior
  select date_trunc('day', min(ts), 'UTC') - interval '3 hours' into v_charla from _f where acredita;
  update _f f set ts = v_charla - (2 + abs(hashtext(a.entity_id)) % 14) * interval '1 minute' + (f.id - a.id) * interval '1 second'
  from _f a where a.acredita and f.tanda = a.tanda and f.id between a.id and a.id + 3;

  update _f set ts = v_hoy - interval '300 days' + (id - (select min(id) from _f)) * interval '2 seconds' where ts is null;
  update audit_logs l set created_at = f.ts from _f f where f.id = l.id;

  -- cada registro toma la fecha del movimiento que lo escribió
  for t in select c.table_name tabla, c.column_name col from information_schema.columns c join information_schema.tables b using (table_schema, table_name)
           where c.table_schema = 'public' and b.table_type = 'BASE TABLE' and c.data_type = 'timestamp with time zone'
             and c.table_name not in ('audit_logs','notifications') and c.column_name <> 'updated_at'
             and exists (select from information_schema.columns k where k.table_schema = 'public' and k.table_name = c.table_name and k.column_name = 'id') loop
    execute format($q$update %1$I x set %2$I = coalesce((select max(l.created_at) from audit_logs l where l.entity = %1$L and l.entity_id = x.id::text and l.diff_json ? %2$L), x.%2$I)
                      where x.%2$I between now() - interval '1 hour' and now()$q$, t.tabla, t.col);
  end loop;

  -- ajustes donde la fecha tiene un sentido propio
  update comprehension_tests set started_at = taken_at - interval '11 minutes' where taken_at is not null;
  update socioeconomic_evaluations set scheduled_for = (visited_at at time zone 'UTC')::date where visited_at is not null;
  update pastoral_interventions set created_at = intervention_date::timestamp at time zone 'UTC' + interval '21 hours';
  update notifications n set created_at = v_hoy - (1 + abs(hashtext(n.id::text)) % 20) * interval '1 day' + (abs(hashtext(n.title || n.id::text)) % 540) * interval '1 minute';

  -- quienes ya asistieron lo hicieron en una charla que ya pasó; las próximas quedan para reservar
  insert into info_sessions (convocation_id, starts_at, place, capacity)
  select c.id, v_charla, 'Sede de la universidad, aula magna', 60 from convocations c
  where exists (select from info_sessions_attendance i join applications a on a.id = i.application_id where a.convocation_id = c.id and i.attended);
  update info_sessions_attendance i set session_id = s.id
  from applications a, info_sessions s where a.id = i.application_id and s.convocation_id = a.convocation_id and s.starts_at = v_charla and i.attended;
end $$;
set session_replication_role = origin;

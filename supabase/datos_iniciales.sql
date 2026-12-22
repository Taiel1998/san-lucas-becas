-- Datos iniciales: catálogos y configuración que la aplicación necesita para funcionar.
-- Corre en la demo local y también en Supabase (después de las migraciones 0001 a 0005).
-- Las universidades son las que la Fundación nombró en el kickoff. Carreras, localidades,
-- umbrales, pesos, texto del test y material de estudio son VALORES DE EJEMPLO: se editan
-- desde la aplicación (Convocatorias y Configuración) o acá mismo antes de cargar.
-- No contiene personas ni cuentas.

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
 'Texto del test de lectocomprensión'),
 ('portada','{"video_url":""}','Video explicativo de la página de inicio (enlace de YouTube, Vimeo o archivo MP4)');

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

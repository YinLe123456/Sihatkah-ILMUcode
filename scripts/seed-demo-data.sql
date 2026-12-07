-- ============================================================================
-- Sihatkah — Judge demo dataset (idempotent). User id is looked up by email.
-- All data is FICTIONAL sample data for hackathon judges.
-- ============================================================================

do $$
declare
  demo_id uuid;
  kcal numeric := 2169;  -- Mifflin–St Jeor: 48y male, 170cm, 75kg, light
  med_metformin uuid;
  med_glipizide uuid;
  routine_glucose uuid;
  routine_bp uuid;
  routine_walk uuid;
  routine_water uuid;
  routine_meal uuid;
  rec_id uuid;
begin
  select id into demo_id from auth.users where email = 'sihatkah.demo@example.com';
  if demo_id is null then
    raise exception 'Demo auth user missing — run seed-demo-account.sql first';
  end if;

  -- ------------------------------------------------------------------
  -- 1. Profile: completed onboarding (conditions, profile, reminders)
  -- ------------------------------------------------------------------
  insert into public.profiles (id, email, full_name, preferred_name, language,
      onboarding, onboarding_completed, nutrition_alerts, ai_processing_consent,
      notification_preferences)
  values (
    demo_id, 'sihatkah.demo@example.com', 'Sihatkah Demo', 'Demo', 'en',
    jsonb_build_object(
      'conditions', jsonb_build_array('diabetes','hypertension','cholesterol'),
      'otherConditions', '',
      'trackers', jsonb_build_array('glucose','bloodPressure','cholesterol','medication','meals','activity'),
      'preferredName', 'Demo',
      'age', '48',
      'language', 'en',
      'checkInTime', '08:00',
      'goal', 'General wellbeing and record keeping',
      'sex', 'male',
      'heightCm', '170',
      'weightKg', '75',
      'activityLevel', 'light',
      'energyEstimationOptIn', true,
      'targetMode', 'estimated',
      'recordingMethod', 'manual',
      'nutritionAlerts', true,
      'mealReminders', jsonb_build_object('breakfast','07:30','lunch','12:30','dinner','19:00')
    ),
    true, true, true,
    jsonb_build_object('nutritionAlerts', true, 'mealReminders', true, 'medicationReminders', true)
  )
  on conflict (id) do update set
    onboarding = excluded.onboarding,
    onboarding_completed = true,
    preferred_name = 'Demo',
    updated_at = now();

  -- ------------------------------------------------------------------
  -- 2. Nutrition targets — the app's own generalReferences() values
  --    (Mifflin–St Jeor estimate + WHO/MOH general references)
  -- ------------------------------------------------------------------
  insert into public.nutrition_targets (user_id, nutrient_key, value, unit, source, enabled)
  values
    (demo_id, 'calories',  2169, 'kcal/day', 'calculated-estimate', true),
    (demo_id, 'carbs',      298, 'g/day',    'calculated-estimate', true),
    (demo_id, 'sugar',     null, 'g/day',    'not-configured',      true),
    (demo_id, 'sodium',    2000, 'mg/day',   'general-reference',   true),
    (demo_id, 'protein',     50, 'g/day',    'general-reference',   true),
    (demo_id, 'fat',        66,  'g/day',    'calculated-estimate', true),
    (demo_id, 'satfat',     24,  'g/day',    'calculated-estimate', true),
    (demo_id, 'freeSugar',  54,  'g/day',    'general-reference',   true),
    (demo_id, 'fibre',      25,  'g/day',    'general-reference',   true)
  on conflict (user_id, nutrient_key) do update set
    value = excluded.value, unit = excluded.unit, source = excluded.source, updated_at = now();

  -- ------------------------------------------------------------------
  -- 3. Health records (food, glucose, BP, cholesterol). Keyed by
  --    (category, recorded_date, recorded_time) so re-runs never duplicate.
  -- ------------------------------------------------------------------
  -- Food — 3 Dec
  insert into public.health_records (user_id, category, title, recorded_date, recorded_time, unit, description, context, method, nutrition)
  select demo_id, 'meal', t.title, t.d::date, t.tm::time, null, t.descr, t.ctx, 'manual', t.nut
  from (values
    ('Roti canai with dhal','2026-12-03','07:40','1 serving (≈ 110 g) + 1 small bowl dhal',
     'Breakfast', jsonb_build_object('kcal',491,'carbs',62.0,'sugar',5.1,'protein',13.0,'fat',20.5,'satfat',9.8,'fibre',4.2,'sodium',845,'freeSugar',null,'partial',true)),
    ('Teh tarik','2026-12-03','07:45','1 cup (≈ 250 ml)',
     'Breakfast', jsonb_build_object('kcal',182,'carbs',26.5,'sugar',22.0,'protein',6.2,'fat',5.8,'satfat',3.6,'fibre',0,'sodium',95,'freeSugar',22.0,'partial',true)),
    ('Chicken rice with cucumber','2026-12-03','13:00','1 plate (rice ≈ 250 g, chicken ≈ 120 g)',
     'Lunch', jsonb_build_object('kcal',607,'carbs',78.5,'sugar',6.0,'protein',32.0,'fat',17.5,'satfat',4.6,'fibre',2.6,'sodium',1180,'freeSugar',null,'partial',true)),
    ('Steamed fish with white rice and vegetables','2026-12-03','19:30','1 plate (fish ≈ 130 g, rice ≈ 200 g)',
     'Dinner', jsonb_build_object('kcal',520,'carbs',55.0,'sugar',3.5,'protein',34.0,'fat',13.0,'satfat',3.1,'fibre',3.8,'sodium',520,'freeSugar',null,'partial',true))
  ) as t(title,d,tm,descr,ctx,nut)
  where not exists (
    select 1 from public.health_records hr
    where hr.user_id = demo_id and hr.category='meal' and hr.recorded_date=t.d::date and hr.recorded_time=t.tm::time and hr.title=t.title
  );

  -- Food — 4 Dec
  insert into public.health_records (user_id, category, title, recorded_date, recorded_time, unit, description, context, method, nutrition)
  select demo_id, 'meal', t.title, t.d::date, t.tm::time, null, t.descr, t.ctx, 'manual', t.nut
  from (values
    ('Wholemeal toast with boiled egg and coffee','2026-12-04','07:45','2 slices toast + 1 boiled egg + 1 cup coffee (≈ 15 g sugar)',
     'Breakfast', jsonb_build_object('kcal',415,'carbs',44.0,'sugar',17.0,'protein',14.5,'fat',16.0,'satfat',4.2,'fibre',5.5,'sodium',560,'freeSugar',15.0,'partial',true)),
    ('Nasi lemak with sambal and boiled egg','2026-12-04','13:05','1 plate (rice ≈ 250 g)',
     'Lunch', jsonb_build_object('kcal',730,'carbs',86.0,'sugar',7.5,'protein',18.5,'fat',33.0,'satfat',12.4,'fibre',3.2,'sodium',1420,'freeSugar',null,'partial',true)),
    ('Chicken soup with rice','2026-12-04','19:30','1 bowl soup + 1 bowl rice (≈ 180 g)',
     'Dinner', jsonb_build_object('kcal',480,'carbs',58.0,'sugar',4.0,'protein',28.0,'fat',12.0,'satfat',3.3,'fibre',2.4,'sodium',890,'freeSugar',null,'partial',true)),
    ('Apple','2026-12-04','16:30','1 medium (≈ 180 g)',
     'Snack', jsonb_build_object('kcal',95,'carbs',25.0,'sugar',19.0,'protein',0.5,'fat',0.3,'satfat',0.1,'fibre',4.4,'sodium',2,'freeSugar',0,'partial',true))
  ) as t(title,d,tm,descr,ctx,nut)
  where not exists (
    select 1 from public.health_records hr
    where hr.user_id = demo_id and hr.category='meal' and hr.recorded_date=t.d::date and hr.recorded_time=t.tm::time and hr.title=t.title
  );

  -- Food — 5 Dec
  insert into public.health_records (user_id, category, title, recorded_date, recorded_time, unit, description, context, method, nutrition)
  select demo_id, 'meal', t.title, t.d::date, t.tm::time, null, t.descr, t.ctx, 'manual', t.nut
  from (values
    ('Oatmeal with banana','2026-12-05','07:50','1 bowl (oats ≈ 45 g dry) + 1 small banana',
     'Breakfast', jsonb_build_object('kcal',330,'carbs',60.0,'sugar',17.0,'protein',8.5,'fat',6.0,'satfat',1.2,'fibre',7.0,'sodium',120,'freeSugar',0,'partial',true)),
    ('Char kuey teow','2026-12-05','13:00','1 plate (≈ 350 g)',
     'Lunch', jsonb_build_object('kcal',745,'carbs',82.0,'sugar',6.5,'protein',22.0,'fat',35.0,'satfat',13.2,'fibre',3.0,'sodium',1560,'freeSugar',null,'partial',true)),
    ('Grilled chicken with vegetables','2026-12-05','19:35','1 breast (≈ 140 g) + mixed vegetables',
     'Dinner', jsonb_build_object('kcal',390,'carbs',18.0,'sugar',6.0,'protein',36.0,'fat',18.5,'satfat',5.0,'fibre',5.2,'sodium',480,'freeSugar',null,'partial',true)),
    ('Unsweetened tea','2026-12-05','16:00','1 cup (≈ 240 ml)',
     'Beverage', jsonb_build_object('kcal',2,'carbs',0.5,'sugar',0,'protein',0,'fat',0,'satfat',0,'fibre',0,'sodium',5,'freeSugar',0,'partial',true))
  ) as t(title,d,tm,descr,ctx,nut)
  where not exists (
    select 1 from public.health_records hr
    where hr.user_id = demo_id and hr.category='meal' and hr.recorded_date=t.d::date and hr.recorded_time=t.tm::time and hr.title=t.title
  );

  -- Food — 6 Dec (approaching/exceeding limits: nasi lemak-style day with milk tea)
  insert into public.health_records (user_id, category, title, recorded_date, recorded_time, unit, description, context, method, nutrition)
  select demo_id, 'meal', t.title, t.d::date, t.tm::time, null, t.descr, t.ctx, 'manual', t.nut
  from (values
    ('Roti telur with dhal','2026-12-06','07:40','1 serving (≈ 130 g) + dhal',
     'Breakfast', jsonb_build_object('kcal',555,'carbs',66.0,'sugar',5.0,'protein',16.0,'fat',24.5,'satfat',11.6,'fibre',4.0,'sodium',910,'freeSugar',null,'partial',true)),
    ('Chicken chop with gravy, French fries and salad','2026-12-06','13:00','1 plate (chicken ≈ 150 g, fries ≈ 120 g)',
     'Lunch', jsonb_build_object('kcal',880,'carbs',74.0,'sugar',9.0,'protein',38.0,'fat',48.0,'satfat',14.8,'fibre',4.5,'sodium',1350,'freeSugar',6.0,'partial',true)),
    ('Milk tea (teh susu)','2026-12-06','13:10','1 glass (≈ 300 ml)',
     'Beverage', jsonb_build_object('kcal',210,'carbs',30.0,'sugar',26.0,'protein',6.5,'fat',7.0,'satfat',4.3,'fibre',0,'sodium',105,'freeSugar',26.0,'partial',true)),
    ('Rice with steamed chicken and vegetables','2026-12-06','19:30','1 plate (rice ≈ 180 g, chicken ≈ 110 g)',
     'Dinner', jsonb_build_object('kcal',470,'carbs',52.0,'sugar',3.0,'protein',29.0,'fat',12.5,'satfat',3.0,'fibre',3.6,'sodium',540,'freeSugar',null,'partial',true))
  ) as t(title,d,tm,descr,ctx,nut)
  where not exists (
    select 1 from public.health_records hr
    where hr.user_id = demo_id and hr.category='meal' and hr.recorded_date=t.d::date and hr.recorded_time=t.tm::time and hr.title=t.title
  );

  -- Food — 7 Dec (dinner intentionally unrecorded for judges)
  insert into public.health_records (user_id, category, title, recorded_date, recorded_time, unit, description, context, method, nutrition)
  select demo_id, 'meal', t.title, t.d::date, t.tm::time, null, t.descr, t.ctx, 'manual', t.nut
  from (values
    ('Wholemeal bread with boiled egg and unsweetened coffee','2026-12-07','07:45','2 slices + 1 egg + 1 cup',
     'Breakfast', jsonb_build_object('kcal',385,'carbs',40.0,'sugar',9.0,'protein',15.0,'fat',15.5,'satfat',4.0,'fibre',5.8,'sodium',520,'freeSugar',7.0,'partial',true)),
    ('Nasi goreng with fried egg and cucumber','2026-12-07','13:00','1 plate (rice ≈ 260 g)',
     'Lunch', jsonb_build_object('kcal',665,'carbs',80.0,'sugar',5.5,'protein',20.0,'fat',26.5,'satfat',9.4,'fibre',3.2,'sodium',1290,'freeSugar',null,'partial',true))
  ) as t(title,d,tm,descr,ctx,nut)
  where not exists (
    select 1 from public.health_records hr
    where hr.user_id = demo_id and hr.category='meal' and hr.recorded_date=t.d::date and hr.recorded_time=t.tm::time and hr.title=t.title
  );

  -- Blood glucose — fasting (before breakfast) + 2h post-lunch
  insert into public.health_records (user_id, category, title, recorded_date, recorded_time, value, unit, description, context, method)
  select demo_id, 'glucose', 'Blood glucose', t.d::date, t.tm::time, t.v, 'mmol/L', '', t.ctx, 'manual'
  from (values
    ('2026-12-03','07:30','7.4','Fasting (before breakfast)'),
    ('2026-12-03','15:30','10.2','2 hours after lunch'),
    ('2026-12-04','07:30','7.1','Fasting (before breakfast)'),
    ('2026-12-04','15:30','9.8','2 hours after lunch'),
    ('2026-12-05','07:30','6.8','Fasting (before breakfast)'),
    ('2026-12-05','15:30','8.9','2 hours after lunch'),
    ('2026-12-06','07:30','7.3','Fasting (before breakfast)'),
    ('2026-12-06','15:30','10.5','2 hours after lunch'),
    ('2026-12-07','07:30','6.9','Fasting (before breakfast)')
  ) as t(d,tm,v,ctx)
  where not exists (
    select 1 from public.health_records hr
    where hr.user_id = demo_id and hr.category='glucose' and hr.recorded_date=t.d::date and hr.recorded_time=t.tm::time
  );

  -- Blood pressure — morning + evening
  insert into public.health_records (user_id, category, title, recorded_date, recorded_time, value, unit, description, context, method)
  select demo_id, 'bloodPressure', 'Blood pressure', t.d::date, t.tm::time, t.v, 'mmHg', t.descr, t.ctx, 'manual'
  from (values
    ('2026-12-03','07:35','145/92','Morning reading','','Morning'),
    ('2026-12-03','21:00','138/88','Evening reading','','Evening'),
    ('2026-12-04','07:35','142/89','Morning reading','','Morning'),
    ('2026-12-04','21:00','135/85','Evening reading','','Evening'),
    ('2026-12-05','07:35','136/86','Morning reading','','Morning'),
    ('2026-12-05','21:00','132/84','Evening reading','','Evening'),
    ('2026-12-06','07:35','140/90','Morning reading','','Morning'),
    ('2026-12-06','21:00','137/86','Evening reading','','Evening'),
    ('2026-12-07','07:35','134/85','Morning reading','','Morning')
  ) as t(d,tm,v,descr,extra,ctx)
  where not exists (
    select 1 from public.health_records hr
    where hr.user_id = demo_id and hr.category='bloodPressure' and hr.recorded_date=t.d::date and hr.recorded_time=t.tm::time
  );

  -- Cholesterol — one fasting lab panel (4 Dec). Stored as lipid JSON in
  -- nutrition jsonb (mirrors the app's cholesterol record format).
  insert into public.health_records (user_id, category, title, recorded_date, recorded_time, unit, description, context, method, nutrition)
  select demo_id, 'cholesterol', 'Fasting lipid panel (demo)', '2026-12-04', '09:00', 'mmol/L',
    'Fictional demonstration laboratory report.',
    'Fasting', 'manual',
    jsonb_build_object(
      'totalCholesterol', 6.2,
      'ldl', 4.0,
      'hdl', 1.1,
      'triglycerides', 2.4,
      'nonHdl', 5.1,
      'fasting', 'fasting',
      'labRanges', 'TC < 5.20 mmol/L, LDL < 3.00 mmol/L, HDL > 1.00 mmol/L, Triglycerides < 1.70 mmol/L, Non-HDL < 3.80 mmol/L',
      'notes', 'Fictional demonstration data for the ILMUcode: Jom Bina 2026 judges.'
    )
  where not exists (
    select 1 from public.health_records hr
    where hr.user_id = demo_id and hr.category='cholesterol' and hr.recorded_date='2026-12-04'
  );

  -- ------------------------------------------------------------------
  -- 4. Medications — clearly labelled demo schedules
  -- ------------------------------------------------------------------
  insert into public.medications (user_id, name, type, dosage, unit, frequency, times, days, start_date, meal_instruction, reminders, notes)
  select demo_id, 'Metformin (Demo)', 'Tablet', '500', 'mg', 'Twice daily', '{08:00,20:00}',
    '{Mon,Tue,Wed,Thu,Fri,Sat,Sun}', '2026-12-03', 'After meals', true,
    'Sample medication for demonstration only — not a treatment recommendation.'
  where not exists (select 1 from public.medications m where m.user_id = demo_id and m.name = 'Metformin (Demo)')
  returning id into med_metformin;

  if med_metformin is null then
    select id into med_metformin from public.medications where user_id = demo_id and name = 'Metformin (Demo)';
  end if;

  insert into public.medications (user_id, name, type, dosage, unit, frequency, times, days, start_date, meal_instruction, reminders, notes)
  select demo_id, 'Glipizide (Demo)', 'Tablet', '5', 'mg', 'Once daily', '{07:30}',
    '{Mon,Tue,Wed,Thu,Fri,Sat,Sun}', '2026-12-03', 'Before breakfast', true,
    'Sample medication for demonstration only — not a treatment recommendation.'
  where not exists (select 1 from public.medications m where m.user_id = demo_id and m.name = 'Glipizide (Demo)')
  returning id into med_glipizide;

  if med_glipizide is null then
    select id into med_glipizide from public.medications where user_id = demo_id and name = 'Glipizide (Demo)';
  end if;

  -- Intake logs 3–7 Dec: morning glipizide + evening metformin.
  -- 3–5 Dec fully logged (mix of taken/missed); 6 Dec evening metformin left
  -- for judges; 7 Dec both doses upcoming/incomplete.
  insert into public.medication_intakes (user_id, medication_id, intake_date, scheduled_time, actual_time, status, note)
  select demo_id, t.med_id, t.d::date, t.tm::time, t.actual::time, t.status, null
  from (values
    (med_glipizide, '2026-12-03','07:30','07:35','taken'),
    (med_metformin, '2026-12-03','20:00','20:10','taken'),
    (med_glipizide, '2026-12-04','07:30','07:32','taken'),
    (med_metformin, '2026-12-04','20:00',null,'missed'),
    (med_glipizide, '2026-12-05','07:30','07:40','taken'),
    (med_metformin, '2026-12-05','20:00','20:05','taken'),
    (med_glipizide, '2026-12-06','07:30','07:34','taken')
  ) as t(med_id,d,tm,actual,status)
  on conflict (medication_id, intake_date, scheduled_time) do nothing;

  -- ------------------------------------------------------------------
  -- 5. Daily routine — activities with mixed completion
  -- ------------------------------------------------------------------
  insert into public.routine_activities (user_id, name, type, time, days, start_date, reminders, notes, medication_schedule_id)
  select demo_id, 'Morning glucose check', 'glucose', '07:30', '{Mon,Tue,Wed,Thu,Fri,Sat,Sun}', '2026-12-03', true, null, null
  where not exists (select 1 from public.routine_activities ra where ra.user_id = demo_id and ra.name = 'Morning glucose check')
  returning id into routine_glucose;
  if routine_glucose is null then
    select id into routine_glucose from public.routine_activities where user_id = demo_id and name = 'Morning glucose check';
  end if;

  insert into public.routine_activities (user_id, name, type, time, days, start_date, reminders, notes, medication_schedule_id)
  select demo_id, 'Morning blood pressure check', 'bloodPressure', '07:35', '{Mon,Tue,Wed,Thu,Fri,Sat,Sun}', '2026-12-03', true, null, null
  where not exists (select 1 from public.routine_activities ra where ra.user_id = demo_id and ra.name = 'Morning blood pressure check')
  returning id into routine_bp;
  if routine_bp is null then
    select id into routine_bp from public.routine_activities where user_id = demo_id and name = 'Morning blood pressure check';
  end if;

  insert into public.routine_activities (user_id, name, type, time, days, start_date, reminders, notes, medication_schedule_id)
  select demo_id, 'Evening walk', 'exercise', '18:30', '{Mon,Tue,Wed,Thu,Fri,Sat,Sun}', '2026-12-03', true, null, null
  where not exists (select 1 from public.routine_activities ra where ra.user_id = demo_id and ra.name = 'Evening walk')
  returning id into routine_walk;
  if routine_walk is null then
    select id into routine_walk from public.routine_activities where user_id = demo_id and name = 'Evening walk';
  end if;

  insert into public.routine_activities (user_id, name, type, time, days, start_date, reminders, notes, medication_schedule_id)
  select demo_id, 'Record meals', 'meal', '19:00', '{Mon,Tue,Wed,Thu,Fri,Sat,Sun}', '2026-12-03', true, null, null
  where not exists (select 1 from public.routine_activities ra where ra.user_id = demo_id and ra.name = 'Record meals')
  returning id into routine_meal;
  if routine_meal is null then
    select id into routine_meal from public.routine_activities where user_id = demo_id and name = 'Record meals';
  end if;

  insert into public.routine_activities (user_id, name, type, time, days, start_date, reminders, notes, medication_schedule_id)
  select demo_id, 'Metformin (Demo) — evening', 'medication', '20:00', '{Mon,Tue,Wed,Thu,Fri,Sat,Sun}', '2026-12-03', true, null, med_metformin
  where not exists (select 1 from public.routine_activities ra where ra.user_id = demo_id and ra.name = 'Metformin (Demo) — evening')
  returning id into routine_water;
  if routine_water is null then
    select id into routine_water from public.routine_activities where user_id = demo_id and name = 'Metformin (Demo) — evening';
  end if;

  -- Completions: glucose/BP done 3–7 Dec; walks done 3–5 Dec, missed 6 Dec,
  -- 7 Dec incomplete (today, for judges); meal recording done 3–6 Dec.
  insert into public.routine_completions (user_id, activity_id, completion_date, completed)
  select demo_id, t.act_id, t.d::date, t.done
  from (values
    (routine_glucose, '2026-12-03', true), (routine_glucose, '2026-12-04', true), (routine_glucose, '2026-12-05', true),
    (routine_glucose, '2026-12-06', true), (routine_glucose, '2026-12-07', true),
    (routine_bp, '2026-12-03', true), (routine_bp, '2026-12-04', true), (routine_bp, '2026-12-05', true),
    (routine_bp, '2026-12-06', true), (routine_bp, '2026-12-07', true),
    (routine_walk, '2026-12-03', true), (routine_walk, '2026-12-04', true), (routine_walk, '2026-12-05', true),
    (routine_walk, '2026-12-06', false),
    (routine_meal, '2026-12-03', true), (routine_meal, '2026-12-04', true), (routine_meal, '2026-12-05', true),
    (routine_meal, '2026-12-06', true)
  ) as t(act_id,d,done)
  on conflict (activity_id, completion_date) do nothing;

  -- Lifestyle/symptom notes — a couple of realistic entries
  insert into public.health_records (user_id, category, title, recorded_date, recorded_time, description, method)
  select demo_id, 'note', t.title, t.d::date, t.tm::time, t.descr, 'manual'
  from (values
    ('Evening walk','2026-12-05','19:20','Walked about 30 minutes around the neighbourhood. Feeling well.'),
    ('Mild headache','2026-12-06','14:30','Mild headache after lunch; resolved after rest and water.')
  ) as t(title,d,tm,descr)
  where not exists (
    select 1 from public.health_records hr
    where hr.user_id = demo_id and hr.category='note' and hr.recorded_date=t.d::date and hr.recorded_time=t.tm::time and hr.title=t.title
  );

  RAISE NOTICE 'Demo dataset ready for user %', demo_id;
  select demo_id into rec_id;
end $$;

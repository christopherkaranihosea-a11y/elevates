ALTER TABLE conferences ADD COLUMN IF NOT EXISTS room_name TEXT;
UPDATE conferences SET room_name='ElevateLegacy'||id::text||replace(gen_random_uuid()::text,'-','') WHERE room_name IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS conferences_room_name_uidx ON conferences(room_name);
UPDATE conferences SET meeting_link='https://elevate-system-hub.hatchable.site/meeting.html?room='||room_name WHERE meeting_link IS NULL OR meeting_link='';
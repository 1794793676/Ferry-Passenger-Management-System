-- Run after 06 in the practice database. Existing deadlines remain unchanged.
USE ferry_terminal;
UPDATE booking_policy SET selection_minutes=5, payment_minutes=5, max_tickets=5 WHERE id=1;
SELECT selection_minutes,payment_minutes,max_tickets FROM booking_policy WHERE id=1;

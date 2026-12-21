-- Read-only review of contact details already stored (ADM-05 of the 24 Nov 2026 UAT report).
-- The registration form, the kiosk and the API now refuse these values for NEW entries; rows saved before that are not changed.
-- Run against a copy or in a read-only session, send the result to the help desk, and correct the rows through the admin screens.
-- Nothing here writes data.

-- 1. Mobile numbers that are not a plausible phone number (letters, or too short / too long once separators are removed).
SELECT Id, VisitorReference, FirstName, LastName, MobileNumber, Email
FROM Visitor
WHERE IsDeleted = 0
  AND (
        MobileNumber LIKE '%[^0-9+ ()-]%'
        OR LEN(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(MobileNumber, ' ', ''), '-', ''), '(', ''), ')', ''), '+', '')) NOT BETWEEN 7 AND 15
      );

-- 2. Email addresses without a dot in the domain (for example a@b) or with a space.
SELECT Id, VisitorReference, FirstName, LastName, MobileNumber, Email
FROM Visitor
WHERE IsDeleted = 0
  AND Email IS NOT NULL AND Email <> ''
  AND (Email NOT LIKE '%_@_%._%' OR Email LIKE '% %');

-- 3. National ID numbers that do not have the Sri Lankan shape (9 digits + V/X, or 12 digits).
--    VisitorIdentityType is stored as an integer; NIC is the type the form saves as NICNumber.
SELECT Id, VisitorReference, FirstName, LastName, VisitorIdentityType, NICNumber
FROM Visitor
WHERE IsDeleted = 0
  AND NICNumber IS NOT NULL AND NICNumber <> ''
  AND NOT (
        (LEN(NICNumber) = 10 AND NICNumber LIKE '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][VvXx]')
     OR (LEN(NICNumber) = 12 AND NICNumber NOT LIKE '%[^0-9]%')
      );

-- 4. NIC numbers of the right shape whose birth-day part is impossible (valid: 001-366 men, 501-866 women), e.g. 000000000V.
SELECT Id, VisitorReference, FirstName, LastName, NICNumber
FROM Visitor
WHERE IsDeleted = 0
  AND (
        (LEN(NICNumber) = 10 AND NICNumber LIKE '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][VvXx]'
          AND (CAST(SUBSTRING(NICNumber, 3, 3) AS int) NOT BETWEEN 1 AND 366 AND CAST(SUBSTRING(NICNumber, 3, 3) AS int) NOT BETWEEN 501 AND 866))
     OR (LEN(NICNumber) = 12 AND NICNumber NOT LIKE '%[^0-9]%'
          AND (CAST(SUBSTRING(NICNumber, 5, 3) AS int) NOT BETWEEN 1 AND 366 AND CAST(SUBSTRING(NICNumber, 5, 3) AS int) NOT BETWEEN 501 AND 866))
      );

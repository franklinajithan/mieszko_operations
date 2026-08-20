CREATE TABLE IF NOT EXISTS stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_code TEXT NOT NULL UNIQUE,
  store_name TEXT NOT NULL,
  payment_book_tab TEXT,
  company_name TEXT,
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  postcode TEXT,
  country TEXT DEFAULT 'United Kingdom',
  telephone TEXT,
  email TEXT,
  manager_name TEXT,
  manager_email TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_code TEXT NOT NULL UNIQUE,
  supplier_name TEXT NOT NULL,
  contact_name TEXT,
  email TEXT,
  claim_email TEXT,
  accounts_email TEXT,
  phone TEXT,
  address TEXT,
  payment_terms TEXT,
  notes TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_name_lower ON suppliers (lower(trim(supplier_name)));
CREATE INDEX IF NOT EXISTS idx_stores_payment_book_tab ON stores (payment_book_tab);

INSERT INTO stores (store_code, store_name, payment_book_tab, company_name, city, country, status)
VALUES
  ('HOUN', 'Mieszko Supermarket Hounslow', 'Hounslow', 'Mieszko Retail Ltd', 'London', 'United Kingdom', 'ACTIVE'),
  ('STRT', 'Mieszko Supermarket Streatham', 'Streatham', 'Mieszko Retail Ltd', 'London', 'United Kingdom', 'ACTIVE'),
  ('GRVS', 'Mieszko Supermarket Gravesend', 'Gravesend', 'Mieszko Retail Ltd', 'Kent', 'United Kingdom', 'ACTIVE'),
  ('WTFD', 'Mieszko Supermarket Watford', 'Watford', 'Mieszko Retail Ltd', 'Watford', 'United Kingdom', 'ACTIVE'),
  ('ESTH', 'Mieszko Supermarket Eastham', 'Eastham', 'Mieszko Retail Ltd', 'London', 'United Kingdom', 'ACTIVE'),
  ('HAYS', 'Mieszko Supermarket Hayes', 'Hayes', 'Mieszko Retail Ltd', 'Hayes', 'United Kingdom', 'ACTIVE'),
  ('PERI', 'Mieszko Supermarket Perivale', 'Perivale', 'Mieszko Retail Ltd', 'Greenford', 'United Kingdom', 'ACTIVE'),
  ('MTCH', 'Mieszko Supermarket Mitcham', 'Mitcham', 'Mieszko Retail Ltd', 'Mitcham', 'United Kingdom', 'ACTIVE')
ON CONFLICT (store_code) DO NOTHING;

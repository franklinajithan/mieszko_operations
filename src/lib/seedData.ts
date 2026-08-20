import { getCollectionDocs, addDocument } from './firebase';
import { 
  Store, 
  Supplier, 
  EmailTemplate, 
  EmailContact, 
  EmailGroup, 
  AutomationRule, 
  DeliProduct, 
  Product,
  Task,
  UserAccount
} from '../types';

export const INITIAL_STORES: Omit<Store, 'id'>[] = [
  {
    storeCode: 'HOUN',
    storeName: 'Mieszko Supermarket Hounslow',
    companyName: 'Mieszko Retail Ltd',
    addressLine1: '124 High Street',
    addressLine2: 'Hounslow',
    city: 'London',
    postcode: 'TW3 1NA',
    country: 'United Kingdom',
    telephone: '020 8570 1122',
    email: 'hounslow@mieszko.co.uk',
    managerName: 'Jan Kowalski',
    managerEmail: 'j.kowalski@mieszko.co.uk',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    storeCode: 'STRT',
    storeName: 'Mieszko Supermarket Streatham',
    companyName: 'Mieszko Retail Ltd',
    addressLine1: '210 Streatham High Road',
    addressLine2: 'Streatham',
    city: 'London',
    postcode: 'SW16 1BB',
    country: 'United Kingdom',
    telephone: '020 8677 3344',
    email: 'streatham@mieszko.co.uk',
    managerName: 'Piotr Nowak',
    managerEmail: 'p.nowak@mieszko.co.uk',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    storeCode: 'GRVS',
    storeName: 'Mieszko Supermarket Gravesend',
    companyName: 'Mieszko Retail Ltd',
    addressLine1: '45 New Road',
    addressLine2: 'Gravesend',
    city: 'Kent',
    postcode: 'DA11 0AA',
    country: 'United Kingdom',
    telephone: '01474 355 667',
    email: 'gravesend@mieszko.co.uk',
    managerName: 'Anna Wisniewska',
    managerEmail: 'a.wisniewska@mieszko.co.uk',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    storeCode: 'WTFD',
    storeName: 'Mieszko Supermarket Watford',
    companyName: 'Mieszko Retail Ltd',
    addressLine1: '88 High Street',
    addressLine2: 'Watford',
    city: 'Hertfordshire',
    postcode: 'WD17 2BS',
    country: 'United Kingdom',
    telephone: '01923 221 889',
    email: 'watford@mieszko.co.uk',
    managerName: 'Tomasz Zielinski',
    managerEmail: 't.zielinski@mieszko.co.uk',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    storeCode: 'ESTH',
    storeName: 'Mieszko Supermarket Eastham',
    companyName: 'Mieszko Retail Ltd',
    addressLine1: '302 High Street South',
    addressLine2: 'East Ham',
    city: 'London',
    postcode: 'E6 3RL',
    country: 'United Kingdom',
    telephone: '020 8471 9900',
    email: 'eastham@mieszko.co.uk',
    managerName: 'Michal Lewandowsk',
    managerEmail: 'm.lewandowsk@mieszko.co.uk',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    storeCode: 'HAYS',
    storeName: 'Mieszko Supermarket Hayes',
    companyName: 'Mieszko Retail Ltd',
    addressLine1: '52 Station Road',
    addressLine2: 'Hayes',
    city: 'Middlesex',
    postcode: 'UB3 4DF',
    country: 'United Kingdom',
    telephone: '020 8848 7766',
    email: 'hayes@mieszko.co.uk',
    managerName: 'Katarzyna Wojcik',
    managerEmail: 'k.wojcik@mieszko.co.uk',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    storeCode: 'PERI',
    storeName: 'Mieszko Supermarket Perivale',
    companyName: 'Mieszko Retail Ltd',
    addressLine1: '12 Medway Parade',
    addressLine2: 'Perivale',
    city: 'Greenford',
    postcode: 'UB6 8HR',
    country: 'United Kingdom',
    telephone: '020 8998 4411',
    email: 'perivale@mieszko.co.uk',
    managerName: 'Marek Szymański',
    managerEmail: 'm.szymanski@mieszko.co.uk',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    storeCode: 'MTCH',
    storeName: 'Mieszko Supermarket Mitcham',
    companyName: 'Mieszko Retail Ltd',
    addressLine1: '40 Upper Green East',
    addressLine2: 'Mitcham',
    city: 'London',
    postcode: 'CR4 2PB',
    country: 'United Kingdom',
    telephone: '020 8646 2211',
    email: 'mitcham@mieszko.co.uk',
    managerName: 'Ewa Kaminska',
    managerEmail: 'e.kaminska@mieszko.co.uk',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

export const INITIAL_SUPPLIERS: Omit<Supplier, 'id'>[] = [
  {
    supplierCode: 'SUP-001',
    supplierName: 'Fresh Dairy Direct Ltd',
    contactName: 'David Miller',
    email: 'orders@dairydirect.co.uk',
    claimEmail: 'claims@dairydirect.co.uk',
    accountsEmail: 'accounts@dairydirect.co.uk',
    phone: '0121 445 9900',
    address: 'Dairy Way, Industrial Estate, Birmingham B11 2AA',
    paymentTerms: '30 Days Net',
    notes: 'Primary fresh milk & sour cream supplier',
    active: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    supplierCode: 'SUP-002',
    supplierName: 'Premium Meats Wholesale',
    contactName: 'Robert Sterling',
    email: 'sales@premiummeats.co.uk',
    claimEmail: 'claims@premiummeats.co.uk',
    accountsEmail: 'finance@premiummeats.co.uk',
    phone: '020 7739 1234',
    address: 'Smithfield Market Unit 14, London EC1A 9LH',
    paymentTerms: '14 Days Net',
    notes: 'Fresh sausage, bacon and smoked pork products',
    active: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    supplierCode: 'SUP-003',
    supplierName: 'Golden Bakery Distributors',
    contactName: 'Sarah Jenkins',
    email: 'orders@goldenbakery.co.uk',
    claimEmail: 'claims@goldenbakery.co.uk',
    accountsEmail: 'invoices@goldenbakery.co.uk',
    phone: '0161 832 5544',
    address: 'Bakers Lane, Manchester M4 5DN',
    paymentTerms: '30 Days Net',
    notes: 'Daily artisan rye bread and sweet pastries',
    active: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    supplierCode: 'SUP-004',
    supplierName: 'Euro Food Importers Ltd',
    contactName: 'Gareth Vance',
    email: 'info@eurofoodimports.com',
    claimEmail: 'claims@eurofoodimports.com',
    accountsEmail: 'accounts@eurofoodimports.com',
    phone: '020 8965 8899',
    address: 'Park Royal Industrial Estate, London NW10 7PR',
    paymentTerms: '45 Days Net',
    notes: 'Main grocery ambient importer (pickles, preserves, juices)',
    active: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    supplierCode: 'SUP-005',
    supplierName: 'Polish Cold Cuts Co',
    contactName: 'Adam Mazur',
    email: 'adam@polishcoldcuts.co.uk',
    claimEmail: 'claims@polishcoldcuts.co.uk',
    accountsEmail: 'accounts@polishcoldcuts.co.uk',
    phone: '0113 245 6677',
    address: 'Cold Storage Way, Leeds LS10 1BG',
    paymentTerms: '30 Days Net',
    notes: 'Specialist deli charcuterie & hams',
    active: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    supplierCode: 'SUP-006',
    supplierName: 'Polish Village Bread',
    contactName: 'Maria Nowak',
    email: 'orders@polishvillagebread.co.uk',
    claimEmail: 'claims@polishvillagebread.co.uk',
    accountsEmail: 'accounts@polishvillagebread.co.uk',
    phone: '020 8800 1122',
    address: 'Bakery Yard, London N17 0AB',
    paymentTerms: '14 Days Net',
    notes: 'Fresh bakery deliveries',
    active: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

export const INITIAL_EMAIL_TEMPLATES: Omit<EmailTemplate, 'id'>[] = [
  {
    name: 'Supplier Claim Notice',
    code: 'SUPPLIER_CLAIM',
    subject: 'Claim {{claimNumber}} – Invoice {{invoiceNumber}} – Store {{storeName}}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
  <h2 style="color: #b91c1c; border-bottom: 2px solid #f87171; padding-bottom: 8px;">MIESZKO HEAD OFFICE - SUPPLIER CLAIM</h2>
  <p>Dear <strong>{{supplierName}}</strong> Claims Department,</p>
  <p>Please find details of formal claim <strong>{{claimNumber}}</strong> relating to invoice <strong>{{invoiceNumber}}</strong> for store <strong>{{storeName}}</strong>.</p>
  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 16px; border-radius: 8px; margin: 16px 0;">
    <p style="margin: 4px 0;"><strong>Claim Date:</strong> {{claimDate}}</p>
    <p style="margin: 4px 0;"><strong>Total Claim Value:</strong> <span style="font-size: 18px; color: #b91c1c; font-weight: bold;">£{{claimValue}}</span></p>
  </div>
  <p>Attached is the full itemized Claim Document PDF along with supporting delivery note / invoice evidence.</p>
  <p>Please confirm receipt and process credit note to accounts email.</p>
  <br/>
  <p>Kind regards,<br/><strong>Head Office Claims Team</strong><br/>Mieszko Retail Ltd</p>
</div>`,
    variables: ['claimNumber', 'invoiceNumber', 'storeName', 'supplierName', 'claimDate', 'claimValue'],
    createdBy: 'SYSTEM',
    updatedAt: new Date().toISOString()
  },
  {
    name: 'Missing Delivery Notice',
    code: 'MISSING_DELIVERY',
    subject: 'URGENT: Missing Delivery PO {{purchaseOrder}} – {{storeName}}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
  <h2 style="color: #c2410c;">URGENT DELIVERY DISCREPANCY</h2>
  <p>Dear <strong>{{supplierName}}</strong> Dispatch Team,</p>
  <p>Order PO <strong>{{purchaseOrder}}</strong> scheduled for delivery at <strong>{{storeName}}</strong> on {{deliveryDate}} has not arrived.</p>
  <p>Please advise estimated delivery arrival time or urgent status update.</p>
  <p>Mieszko Head Office Operations</p>
</div>`,
    variables: ['purchaseOrder', 'storeName', 'supplierName', 'deliveryDate'],
    createdBy: 'SYSTEM',
    updatedAt: new Date().toISOString()
  },
  {
    name: 'Weekly Wastage & RTC Report',
    code: 'WEEKLY_WASTAGE_REPORT',
    subject: 'Head Office Weekly Wastage & RTC Summary – Week {{week}}',
    bodyHtml: `<div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
  <h2 style="color: #0369a1;">Weekly Retail Wastage & RTC Performance</h2>
  <p>Hello Management Team,</p>
  <p>The consolidated store wastage and RTC results for week <strong>{{week}}</strong> are now finalized and attached.</p>
  <p>Please review the attached report and store ranking dashboard.</p>
  <p>Regards,<br/>Head Office Operations</p>
</div>`,
    variables: ['week'],
    createdBy: 'SYSTEM',
    updatedAt: new Date().toISOString()
  },
  {
    name: 'Promotion Store Notification',
    code: 'PROMOTION_NOTIFICATION',
    subject: 'NEW PROMOTION RELEASE: {{promotionName}} ({{promotionStart}} to {{promotionEnd}})',
    bodyHtml: `<div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
  <h2 style="color: #15803d;">Promotion Release Notice</h2>
  <p>Attention Store Managers,</p>
  <p>Promotion <strong>{{promotionName}}</strong> starts on <strong>{{promotionStart}}</strong> and ends on <strong>{{promotionEnd}}</strong>.</p>
  <p>Attached are the generated shelf edge labels and promotional posters ready for display.</p>
  <p>Mieszko Head Office Marketing</p>
</div>`,
    variables: ['promotionName', 'promotionStart', 'promotionEnd'],
    createdBy: 'SYSTEM',
    updatedAt: new Date().toISOString()
  }
];

export const INITIAL_AUTOMATION_RULES: Omit<AutomationRule, 'id'>[] = [
  {
    name: 'Auto-Generate Wastage Report Task',
    description: 'When weekly store wastage files are processed, create task for Head Office review.',
    triggerWhen: 'WHEN weekly store wastage files are uploaded',
    ifConditions: 'IF all 7 store files are processed',
    thenActions: 'THEN generate weekly consolidated report & create review task',
    enabled: true,
    autoSend: false,
    runCount: 4
  },
  {
    name: 'Invoice Discrepancy Claim Draft',
    description: 'When an invoice discrepancy exceeds £25, draft a supplier claim.',
    triggerWhen: 'WHEN invoice discrepancy is detected',
    ifConditions: 'IF discrepancy amount > £25',
    thenActions: 'THEN create draft supplier claim & notify Head Office Accounts',
    enabled: true,
    autoSend: false,
    runCount: 7
  },
  {
    name: 'Promotion Labels Auto Distribution',
    description: 'When a promotion is approved, generate labels and draft email to store managers.',
    triggerWhen: 'WHEN promotion status is set to APPROVED',
    ifConditions: 'IF promotion items count > 0',
    thenActions: 'THEN generate promotion label PDF & draft store email',
    enabled: true,
    autoSend: false,
    runCount: 2
  }
];

export async function seedInitialSystemData() {
  try {
    const existingStores = await getCollectionDocs<Store>('stores');
    for (const s of INITIAL_STORES) {
      if (!existingStores.some((e) => e.storeCode === s.storeCode)) {
        await addDocument('stores', s);
      }
    }

    const existingSuppliers = await getCollectionDocs<Supplier>('suppliers');
    for (const sup of INITIAL_SUPPLIERS) {
      if (!existingSuppliers.some((e) => e.supplierCode === sup.supplierCode)) {
        await addDocument('suppliers', sup);
      }
    }

    const existingTemplates = await getCollectionDocs<EmailTemplate>('emailTemplates');
    if (existingTemplates.length === 0) {
      console.log('Seeding email templates...');
      for (const t of INITIAL_EMAIL_TEMPLATES) {
        await addDocument('emailTemplates', t);
      }
    }

    const existingRules = await getCollectionDocs<AutomationRule>('automationRules');
    if (existingRules.length === 0) {
      console.log('Seeding automation rules...');
      for (const r of INITIAL_AUTOMATION_RULES) {
        await addDocument('automationRules', r);
      }
    }

    console.log('Database check/seeding completed.');
  } catch (err) {
    console.warn('Database seeding error (non-fatal):', err);
  }
}

export const seedDatabase = seedInitialSystemData;


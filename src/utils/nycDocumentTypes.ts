// NYC ACRIS document types (web utils/documentTypes.js, verbatim data).
// Used for document labels and, later, the Document advanced search.
export type NycDocType = { label: string; value: string; description: string };
export const documentTypesData: { group: string; types: NycDocType[] }[] = [
  {
    group: 'DEED',
    types: [
      { label: 'AIRRIGHT', value: 'AIRRIGHT', description: 'AIR RIGHTS' },
      {
        label: 'ASSIGN/TERM OF CONTRACT/BID',
        value: 'ACON',
        description: 'ASSIGN/TERM OF CONTRACT/BID',
      },
      {
        label: 'CONDEMNATION PROCEEDINGS',
        value: 'CODP',
        description: 'CONDEMNATION PROCEEDINGS',
      },
      {
        label: 'CONDO DECLARATION',
        value: 'CDEC',
        description: 'CONDO DECLARATION',
      },
      {
        label: 'CONFIRMATORY DEED',
        value: 'CONDEED',
        description: 'CONFIRMATORY DEED',
      },
      {
        label: 'CONTRACT OF SALE',
        value: 'CNTR',
        description: 'CONTRACT OF SALE',
      },
      {
        label: 'CORRECT INDEX/DEED-OFFICE USE',
        value: 'DEED_COR',
        description: 'CORRECT INDEX/DEED-OFFICE USE',
      },
      {
        label: 'CORRECT LIFE ESTATE OFFICE USE',
        value: 'CORR_LE',
        description: 'CORRECT LIFE ESTATE OFFICE USE',
      },
      {
        label: 'CORRECTION DEED',
        value: 'CORRD',
        description: 'CORRECTION DEED',
      },
      {
        label: 'COURT ORDER ADVERSE POSS',
        value: 'DCTO',
        description: 'COURT ORDER ADVERSE POSS.',
      },
      {
        label: 'DECLARATION OF CONDO IN CONDO',
        value: 'SCDEC',
        description: 'DECLARATION OF CONDO IN CONDO',
      },
      {
        label: 'DECLARATION OF MERGER',
        value: 'DECM',
        description: 'DECLARATION OF MERGER',
      },
      { label: 'DEED', value: 'DEED', description: 'DEED' },
      {
        label: 'DEED WITH RESTRICTIVE COVENANT',
        value: 'DEED_RC',
        description: 'DEED WITH RESTRICTIVE COVENANT',
      },
      { label: 'DEED, OTHER', value: 'DEEDO', description: 'DEED, OTHER' },
      {
        label: 'DEED, PRE RPT TAX',
        value: 'DEEDP',
        description: 'DEED, PRE RPT TAX',
      },
      {
        label: 'DEVELOPMENT RIGHTS',
        value: 'DEVR',
        description: 'DEVELOPMENT RIGHTS',
      },
      { label: 'EASEMENT', value: 'EASE', description: 'EASEMENT' },
      { label: 'IN REM DEED', value: 'IDED', description: 'IN REM DEED' },
      { label: 'LEASE', value: 'LEAS', description: 'LEASE' },
      { label: 'LETTERS PATENT', value: 'LTPA', description: 'LETTERS PATENT' },
      {
        label: 'LIFE ESTATE DEED',
        value: 'DEED_LE',
        description: 'LIFE ESTATE DEED',
      },
      {
        label: 'MEMORANDUM OF CONTRACT',
        value: 'MCON',
        description: 'MEMORANDUM OF CONTRACT',
      },
      {
        label: 'MEMORANDUM OF LEASE',
        value: 'MLEA',
        description: 'MEMORANDUM OF LEASE',
      },
      {
        label: 'NOTICE OF APPROPRIATION',
        value: 'NAPP',
        description: 'NOTICE OF APPROPRIATION',
      },
      {
        label: 'REAL ESTATE INV TRUST DEED',
        value: 'REIT',
        description: 'REAL ESTATE INV TRUST DEED',
      },
      { label: 'RTOD', value: 'RTOD', description: 'REVOCATION OF TOD DEED' },
      {
        label: 'SI BILLING UPDATE OFFICE USE',
        value: 'SI_CORR',
        description: 'SI BILLING UPDATE OFFICE USE',
      },
      {
        label: 'SUBORDINATION OF LEASE',
        value: 'SUBL',
        description: 'SUBORDINATION OF LEASE',
      },
      {
        label: 'TIMESHARE DEED',
        value: 'DEED_TS',
        description: 'TIMESHARE DEED',
      },
      { label: 'TORREN', value: 'TORREN', description: 'TORREN' },
      {
        label: 'TRANSFER ON DEATH DEED',
        value: 'TODD',
        description: 'TRANSFER ON DEATH DEED',
      },
      {
        label: 'UNIT ASSIGNMENT',
        value: 'ASTU',
        description: 'UNIT ASSIGNMENT',
      },
      { label: 'VACATE ORDER', value: 'VAC', description: 'VACATE ORDER' },
    ],
  },
  {
    group: 'MORTGAGE',
    types: [
      {
        label: 'ADDITIONAL MORTGAGE TAX',
        value: 'AMTX',
        description: 'ADDITIONAL MORTGAGE TAX',
      },
      { label: 'AGREEMENT', value: 'AGMT', description: 'AGREEMENT' },
      {
        label: 'APP. ORDER BREAKDWN OFFICE USE',
        value: 'APPRT',
        description: 'APP. ORDER BREAKDWN OFFICE USE',
      },
      {
        label: 'XXXX',
        value: 'XXXX',
        description: 'APPRT BREAKDWN OFFICE USE ONLY',
      },
      {
        label: 'ASGN OF ASGN OF L&R',
        value: 'AALR',
        description: 'ASGN OF ASGN OF L&R',
      },
      {
        label: 'ASSIGNMENT OF LEASES AND RENTS',
        value: 'AL&R',
        description: 'ASSIGNMENT OF LEASES AND RENTS',
      },
      {
        label: 'ASSIGNMENT, MORTGAGE',
        value: 'ASST',
        description: 'ASSIGNMENT, MORTGAGE',
      },
      {
        label: 'ASSUMPTION OF MORTGAGE',
        value: 'ASPM',
        description: 'ASSUMPTION OF MORTGAGE',
      },
      {
        label: 'CERTIFICATE OF REDUCTION',
        value: 'CERR',
        description: 'CERTIFICATE OF REDUCTION',
      },
      {
        label: 'COLLATERAL MORTGAGE',
        value: 'CMTG',
        description: 'COLLATERAL MORTGAGE',
      },
      {
        label: 'CORRECTION MORTGAGE',
        value: 'CORRM',
        description: 'CORRECTION MORTGAGE',
      },
      {
        label: 'DECLARATION OF MODIFI OF MRT',
        value: 'DEMM',
        description: 'DECLARATION OF MODIFI OF MRT',
      },
      {
        label: 'MASTER MORTGAGE',
        value: 'MMTG',
        description: 'MASTER MORTGAGE',
      },
      { label: 'MORTGAGE', value: 'MTGE', description: 'MORTGAGE' },
      {
        label: 'MORTGAGE AND CONSOLIDATION',
        value: 'M&CON',
        description: 'MORTGAGE AND CONSOLIDATION',
      },
      {
        label: 'MORTGAGE SPREADER AGREEMENT',
        value: 'SPRD',
        description: 'MORTGAGE SPREADER AGREEMENT',
      },
      {
        label: 'PARTIAL RELEASE OF MORTGAGE',
        value: 'PREL',
        description: 'PARTIAL RELEASE OF MORTGAGE',
      },
      {
        label: 'PARTIAL SATISFACTION',
        value: 'PSAT',
        description: 'PARTIAL SATISFACTION',
      },
      { label: 'RELEASE', value: 'REL', description: 'RELEASE' },
      {
        label: 'SATISFACTION OF MORTGAGE',
        value: 'SAT',
        description: 'SATISFACTION OF MORTGAGE',
      },
      {
        label: 'SUBORDINATION OF MORTGAGE',
        value: 'SUBM',
        description: 'SUBORDINATION OF MORTGAGE',
      },
      {
        label: 'SUNDRY MORTGAGE',
        value: 'SMTG',
        description: 'SUNDRY MORTGAGE',
      },
      {
        label: 'WITHHELD SATISFACTION',
        value: 'WSAT',
        description: 'WITHHELD SATISFACTION',
      },
    ],
  },
  {
    group: 'OTHER',
    types: [
      {
        label: 'AMENDED CONDO DECLARATION',
        value: 'ADEC',
        description: 'AMENDED CONDO DECLARATION',
      },
      {
        label: 'AMENDMENT OF TAX LIEN',
        value: 'AMTL',
        description: 'AMENDMENT OF TAX LIEN',
      },
      {
        label: 'ASSIGNMENT OF LEASE',
        value: 'ASSTO',
        description: 'ASSIGNMENT OF LEASE',
      },
      {
        label: 'ASSIGNMENT OF TAX LIEN',
        value: 'ATL',
        description: 'ASSIGNMENT OF TAX LIEN',
      },
      { label: 'BOND', value: 'BOND', description: 'BOND' },
      {
        label: 'BOTH RPTT AND RETT',
        value: 'RPTT&RET',
        description: 'BOTH RPTT AND RETT',
      },
      {
        label: 'CANCEL/TERM ASGN L&R',
        value: 'CALR',
        description: 'CANCEL/TERM ASGN L&R',
      },
      { label: 'CERTIFICATE', value: 'CERT', description: 'CERTIFICATE' },
      {
        label: 'CERTIFIED COPY OF WILL',
        value: 'WILL',
        description: 'CERTIFIED COPY OF WILL',
      },
      { label: 'CONSENT', value: 'CONS', description: 'CONSENT' },
      {
        label: 'CORRECTION DOC-OFFICE USE ONLY',
        value: 'CORR',
        description: 'CORRECTION DOC-OFFICE USE ONLY',
      },
      { label: 'COURT ORDER', value: 'CTOR', description: 'COURT ORDER' },
      { label: 'DECLARATION', value: 'DECL', description: 'DECLARATION' },
      {
        label: 'DISCHARGE OF TAX LIEN',
        value: 'DTL',
        description: 'DISCHARGE OF TAX LIEN',
      },
      {
        label: 'ESTOPPAL REMOVAL OFFICE USE ON',
        value: 'ESRM',
        description: 'ESTOPPAL REMOVAL OFFICE USE ON',
      },
      {
        label: 'ESTOPPEL FOR OFFICE USE ONLY',
        value: 'ESTL',
        description: 'ESTOPPEL FOR OFFICE USE ONLY',
      },
      { label: 'JUDGMENT', value: 'JUDG', description: 'JUDGMENT' },
      {
        label: 'LANDMARK DESIGNATION',
        value: 'LDMK',
        description: 'LANDMARK DESIGNATION',
      },
      { label: 'LICENSE', value: 'LIC', description: 'LICENSE' },
      {
        label: 'LIEN OF COMMON CHARGES',
        value: 'LOCC',
        description: 'LIEN OF COMMON CHARGES',
      },
      { label: 'MAPS', value: 'MAPS', description: 'MAPS' },
      { label: 'MERGER', value: 'MERG', description: 'MERGER' },
      { label: 'MISCELLANEOUS', value: 'MISC', description: 'MISCELLANEOUS' },
      {
        label: 'NYC REAL PROPERTY TRANSFER TAX',
        value: 'RPTT',
        description: 'NYC REAL PROPERTY TRANSFER TAX',
      },
      {
        label: 'NYS REAL ESTATE TRANSFER TAX',
        value: 'RETT',
        description: 'NYS REAL ESTATE TRANSFER TAX',
      },
      {
        label: 'POWER OF ATTORNEY',
        value: 'PAT',
        description: 'POWER OF ATTORNEY',
      },
      {
        label: 'RELEASE OF ESTATE TAX LIEN',
        value: 'RTXL',
        description: 'RELEASE OF ESTATE TAX LIEN',
      },
      { label: 'RESOLUTION', value: 'RESO', description: 'RESOLUTION' },
      {
        label: 'REVOCATION OF POWER OF ATTORNEY',
        value: 'RPAT',
        description: 'REVOCATION OF POWER OF ATTORNEY',
      },
      {
        label: 'STREET PROCEDURE',
        value: 'STP',
        description: 'STREET PROCEDURE',
      },
      {
        label: 'SUNDRY AGREEMENT',
        value: 'SAGE',
        description: 'SUNDRY AGREEMENT',
      },
      {
        label: 'SUNDRY MISCELLANEOUS',
        value: 'SMIS',
        description: 'SUNDRY MISCELLANEOUS',
      },
      {
        label: 'TAX LIEN SALE CERTIFICATE',
        value: 'TLS',
        description: 'TAX LIEN SALE CERTIFICATE',
      },
      {
        label: 'TERM OF LIEN OF COMMON CHARGES',
        value: 'TOLCC',
        description: 'TERM OF LIEN OF COMMON CHARGES',
      },
      {
        label: 'TERM. OF CONDO DECLARATION',
        value: 'TERDECL',
        description: 'TERM. OF CONDO DECLARATION',
      },
      {
        label: 'TERMINATION OF AGREEMENT',
        value: 'TERA',
        description: 'TERMINATION OF AGREEMENT',
      },
      {
        label: 'TERMINATION OF ASSIGN OF L&R',
        value: 'TL&R',
        description: 'TERMINATION OF ASSIGN OF L&R',
      },
      {
        label: 'TERMINATION OF LEASE OR MEMO',
        value: 'TERL',
        description: 'TERMINATION OF LEASE OR MEMO',
      },
      {
        label: 'TERMINATION OF TRUST',
        value: 'TERT',
        description: 'TERMINATION OF TRUST',
      },
      {
        label: 'ZONING LOT DESCRIPTION',
        value: 'ZONE',
        description: 'ZONING LOT DESCRIPTION',
      },
    ],
  },
  {
    group: 'UCCS',
    types: [
      {
        label: 'AMENDMENT OF FEDERAL LIEN',
        value: 'AMFL',
        description: 'AMENDMENT OF FEDERAL LIEN',
      },
      {
        label: 'CERT NONATTACHMENT FED TAX LIEN',
        value: 'NAFTL',
        description: 'CERT NONATTACHMENT FED TAX LIEN',
      },
      {
        label: 'CONTINUATION OF FEDERAL LIEN',
        value: 'CNFL',
        description: 'CONTINUATION OF FEDERAL LIEN',
      },
      {
        label: 'DISCHARGE OF PROPERTY FROM FTL',
        value: 'DPFTL',
        description: 'DISCHARGE OF PROPERTY FROM FTL',
      },
      {
        label: 'FEDERAL LIEN, OTHER',
        value: 'FTL',
        description: 'FEDERAL LIEN, OTHER',
      },
      {
        label: 'FEDERAL LIEN-IRS',
        value: 'FL',
        description: 'FEDERAL LIEN-IRS',
      },
      {
        label: 'INITIAL COOP UCC1',
        value: 'INIC',
        description: 'INITIAL COOP UCC1',
      },
      { label: 'INITIAL UCC1', value: 'INIT', description: 'INITIAL UCC1' },
      {
        label: 'NOTICE OF ESTATE TAX LIEN',
        value: 'NTXL',
        description: 'NOTICE OF ESTATE TAX LIEN',
      },
      {
        label: 'PARTIAL RELEASE OF FED LIEN',
        value: 'PRFL',
        description: 'PARTIAL RELEASE OF FED LIEN',
      },
      {
        label: 'PARTIAL REVOCATION OF CERT RFL',
        value: 'PRCFL',
        description: 'PARTIAL REVOCATION OF CERT RFL',
      },
      {
        label: 'PARTIAL WITHDRAWAL OF FED LIEN',
        value: 'PWFL',
        description: 'PARTIAL WITHDRAWAL OF FED LIEN',
      },
      {
        label: 'RELEASE OF FEDERAL LIEN',
        value: 'RFL',
        description: 'RELEASE OF FEDERAL LIEN',
      },
      {
        label: 'RELEASE OF FEDERAL TAX LIEN',
        value: 'RFTL',
        description: 'RELEASE OF FEDERAL TAX LIEN',
      },
      {
        label: 'REVOCATION OF CERTIF. OF RFL',
        value: 'RCRFL',
        description: 'REVOCATION OF CERTIF. OF RFL',
      },
      {
        label: 'UCC 5 CORRECTION STATEMENT',
        value: 'CORP',
        description: 'UCC 5 CORRECTION STATEMENT',
      },
      {
        label: 'UCC COOPERATIVE ADDENDUM',
        value: 'UCC_ADEN',
        description: 'UCC COOPERATIVE ADDENDUM',
      },
      { label: 'UCC3 AMENDMENT', value: 'AMND', description: 'UCC3 AMENDMENT' },
      {
        label: 'UCC3 ASSIGNMENT',
        value: 'ASGN',
        description: 'UCC3 ASSIGNMENT',
      },
      {
        label: 'UCC3 ASSUMPTION',
        value: 'ASUM',
        description: 'UCC3 ASSUMPTION',
      },
      {
        label: 'UCC3 BANKRUPTCY',
        value: 'BRUP',
        description: 'UCC3 BANKRUPTCY',
      },
      {
        label: 'UCC3 CONTINUATION',
        value: 'CONT',
        description: 'UCC3 CONTINUATION',
      },
      {
        label: 'UCC3 PARTIAL ASSIGNMENT',
        value: 'PSGN',
        description: 'UCC3 PARTIAL ASSIGNMENT',
      },
      {
        label: 'UCC3 RELEASE/UCC AMENDMENT',
        value: 'RLSE',
        description: 'UCC3 RELEASE/UCC AMENDMENT',
      },
      {
        label: 'UCC3 SUBORDINATION',
        value: 'SUBO',
        description: 'UCC3 SUBORDINATION',
      },
      {
        label: 'UCC3 TERMINATION',
        value: 'TERM',
        description: 'UCC3 TERMINATION',
      },
      {
        label: 'UNIFORM COMMERCIAL CODE 1',
        value: 'UCC1',
        description: 'UNIFORM COMMERCIAL CODE 1',
      },
      {
        label: 'UNIFORM COMMERCIAL CODE 3',
        value: 'UCC3',
        description: 'UNIFORM COMMERCIAL CODE 3',
      },
      {
        label: 'WITHDRAWAL OF A FED LIEN',
        value: 'WFL',
        description: 'WITHDRAWAL OF A FED LIEN',
      },
    ],
  },
];

export const getDocumentLabel = (docType?: string | null): string => {
  if (!docType) return 'Unknown';
  for (const group of documentTypesData) {
    const found = group.types.find(t => t.value === docType);
    if (found) return found.label;
  }
  return docType;
};

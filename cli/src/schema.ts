export interface Flow {
  id: string;
  title: string;
  what: string;
  why: string;
  status: 'candidate' | 'confirmed' | 'deprecated';
  criticality: 'critical' | 'standard' | 'experimental';
  owners: string[];
  steps: string[];
  regions: string[];
  assumptions?: string[];
  evidence?: string[];
}

export interface Assumption {
  text: string;
  status: 'confirmed' | 'inferred';
}

export interface Evidence {
  type: string;
  ref: string;
}

export interface Importance {
  jev: number;
  gate: 'human' | 'agent';
}

export interface DecidedBy {
  actor: 'human' | 'agent';
  who: string;
}

export interface Decision {
  id: string;
  title: string;
  status: 'proposed' | 'confirmed' | 'superseded';
  chosen: string;
  alternatives: string[];
  rationale: string;
  assumptions: Assumption[];
  subjects: string[];
  scope: 'flow' | 'region' | 'workspace';
  importance: Importance;
  decided_by: DecidedBy;
  evidence: Evidence[];
  decided_at: string;
  supersedes?: string;
}

export interface Region {
  id: string;
  kind: 'service' | 'package' | 'db' | '3p' | 'frontend';
  title?: string;
  paths: string[];
  deps: string[];
}

export interface ValidationError {
  file: string;
  field?: string;
  message: string;
}

export function validateFlow(data: any, filename: string): ValidationError[] {
  const errors: ValidationError[] = [];
  
  const required = ['id', 'title', 'what', 'why', 'status', 'criticality', 'owners', 'steps', 'regions'];
  for (const field of required) {
    if (!(field in data)) {
      errors.push({ file: filename, field, message: `Missing required field: ${field}` });
    }
  }
  
  if (data.id && !isValidSlug(data.id)) {
    errors.push({ file: filename, field: 'id', message: 'id must be lowercase-hyphen slug' });
  }
  
  if (data.status && !['candidate', 'confirmed', 'deprecated'].includes(data.status)) {
    errors.push({ file: filename, field: 'status', message: `status must be one of: candidate, confirmed, deprecated` });
  }
  
  if (data.criticality && !['critical', 'standard', 'experimental'].includes(data.criticality)) {
    errors.push({ file: filename, field: 'criticality', message: `criticality must be one of: critical, standard, experimental` });
  }
  
  if (data.owners && !Array.isArray(data.owners)) {
    errors.push({ file: filename, field: 'owners', message: 'owners must be an array' });
  }
  
  if (data.steps && !Array.isArray(data.steps)) {
    errors.push({ file: filename, field: 'steps', message: 'steps must be an array' });
  } else if (data.steps) {
    for (const step of data.steps) {
      if (typeof step !== 'string' || !isValidSlug(step)) {
        errors.push({ file: filename, field: 'steps', message: `step "${step}" must be lowercase-hyphen slug` });
      }
    }
  }
  
  if (data.regions && !Array.isArray(data.regions)) {
    errors.push({ file: filename, field: 'regions', message: 'regions must be an array' });
  }
  
  return errors;
}

export function validateDecision(data: any, filename: string): ValidationError[] {
  const errors: ValidationError[] = [];
  
  const required = [
    'id', 'title', 'status', 'chosen', 'alternatives', 'rationale',
    'assumptions', 'subjects', 'scope', 'importance', 'decided_by', 'evidence', 'decided_at'
  ];
  
  for (const field of required) {
    if (!(field in data)) {
      errors.push({ file: filename, field, message: `Missing required field: ${field}` });
    }
  }
  
  if (data.id && !isValidSlug(data.id)) {
    errors.push({ file: filename, field: 'id', message: 'id must be lowercase-hyphen slug' });
  }
  
  if (data.status && !['proposed', 'confirmed', 'superseded'].includes(data.status)) {
    errors.push({ file: filename, field: 'status', message: `status must be one of: proposed, confirmed, superseded` });
  }
  
  if (data.scope && !['flow', 'region', 'workspace'].includes(data.scope)) {
    errors.push({ file: filename, field: 'scope', message: `scope must be one of: flow, region, workspace` });
  }
  
  if (data.alternatives && !Array.isArray(data.alternatives)) {
    errors.push({ file: filename, field: 'alternatives', message: 'alternatives must be an array' });
  }
  
  if (data.assumptions && !Array.isArray(data.assumptions)) {
    errors.push({ file: filename, field: 'assumptions', message: 'assumptions must be an array' });
  } else if (data.assumptions) {
    for (let i = 0; i < data.assumptions.length; i++) {
      const assumption = data.assumptions[i];
      if (!assumption.text) {
        errors.push({ file: filename, field: `assumptions[${i}].text`, message: 'assumption must have text field' });
      }
      if (!assumption.status || !['confirmed', 'inferred'].includes(assumption.status)) {
        errors.push({ file: filename, field: `assumptions[${i}].status`, message: 'assumption status must be confirmed or inferred' });
      }
    }
  }
  
  if (data.subjects && !Array.isArray(data.subjects)) {
    errors.push({ file: filename, field: 'subjects', message: 'subjects must be an array' });
  }
  
  if (data.importance) {
    if (typeof data.importance.jev !== 'number' || data.importance.jev < 0 || data.importance.jev > 1) {
      errors.push({ file: filename, field: 'importance.jev', message: 'importance.jev must be a number between 0 and 1' });
    }
    if (!data.importance.gate || !['human', 'agent'].includes(data.importance.gate)) {
      errors.push({ file: filename, field: 'importance.gate', message: 'importance.gate must be human or agent' });
    }
  }
  
  if (data.decided_by) {
    if (!data.decided_by.actor || !['human', 'agent'].includes(data.decided_by.actor)) {
      errors.push({ file: filename, field: 'decided_by.actor', message: 'decided_by.actor must be human or agent' });
    }
    if (!data.decided_by.who) {
      errors.push({ file: filename, field: 'decided_by.who', message: 'decided_by.who is required' });
    }
  }
  
  if (data.evidence && !Array.isArray(data.evidence)) {
    errors.push({ file: filename, field: 'evidence', message: 'evidence must be an array' });
  } else if (data.evidence) {
    for (let i = 0; i < data.evidence.length; i++) {
      const ev = data.evidence[i];
      if (!ev.type) {
        errors.push({ file: filename, field: `evidence[${i}].type`, message: 'evidence must have type field' });
      }
      if (!ev.ref) {
        errors.push({ file: filename, field: `evidence[${i}].ref`, message: 'evidence must have ref field' });
      }
    }
  }
  
  if (data.decided_at && !isValidDate(data.decided_at)) {
    errors.push({ file: filename, field: 'decided_at', message: 'decided_at must be a valid ISO date (YYYY-MM-DD)' });
  }
  
  return errors;
}

export function validateRegion(data: any, filename: string): ValidationError[] {
  const errors: ValidationError[] = [];
  
  const required = ['id', 'kind', 'paths', 'deps'];
  for (const field of required) {
    if (!(field in data)) {
      errors.push({ file: filename, field, message: `Missing required field: ${field}` });
    }
  }
  
  if (data.id && !isValidSlug(data.id)) {
    errors.push({ file: filename, field: 'id', message: 'id must be lowercase-hyphen slug' });
  }
  
  if (data.kind && !['service', 'package', 'db', '3p', 'frontend'].includes(data.kind)) {
    errors.push({ file: filename, field: 'kind', message: `kind must be one of: service, package, db, 3p, frontend` });
  }
  
  if (data.paths && !Array.isArray(data.paths)) {
    errors.push({ file: filename, field: 'paths', message: 'paths must be an array' });
  }
  
  if (data.deps && !Array.isArray(data.deps)) {
    errors.push({ file: filename, field: 'deps', message: 'deps must be an array' });
  }
  
  return errors;
}

function isValidSlug(str: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(str);
}

function isValidDate(str: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(str) && !isNaN(Date.parse(str));
}

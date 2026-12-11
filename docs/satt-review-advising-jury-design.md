# Diseño de los módulos Revisor, Asesor y Jurado

## Alcance y decisiones

El cliente actual es Angular standalone. Las propuestas de demostración se guardan en `sessionStorage`; eso no ofrece persistencia compartida, control de concurrencia, auditoría ni seguridad. Por ello, las reglas indicadas aquí deben aplicarse en el backend y no confiar en validaciones del navegador. No se agrega una API ficticia al frontend.

El diseño asume una API REST JSON y PostgreSQL como referencia SQL. Si el backend institucional usa otro motor, se deben adaptar tipos UUID, JSONB e índices parciales. Las tablas `app_user`, `proposal`, `academic_record` y `payment` representan entidades centrales existentes y se referencian por UUID; sus definiciones no se duplican aquí.

## Modelo relacional

Guardar archivos en almacenamiento de objetos privado. La base conserva metadatos, hash, versión, formato y vínculo al objeto. Emitir documentos con plantillas versionadas y registrar cada emisión como un evento inmutable.

```sql
CREATE TYPE review_verdict AS ENUM ('approved_with_observations', 'approved', 'rejected');
CREATE TYPE advising_kind AS ENUM ('individual', 'free', 'workshop');
CREATE TYPE advising_session_state AS ENUM ('scheduled', 'completed', 'cancelled');
CREATE TYPE session_result AS ENUM ('approved', 'observed');
CREATE TYPE jury_verdict AS ENUM ('approved', 'observed', 'unfavorable');
CREATE TYPE defense_result AS ENUM ('not_presented', 'approved_regular', 'approved_good', 'approved_excellent', 'failed');
CREATE TYPE workflow_document_kind AS ENUM (
  'review_report', 'GYT_FR_74', 'ethics_letter', 'institution_permission', 'GYT_FR_65',
  'updated_thesis', 'turnitin_ai', 'turnitin_similarity', 'advising_summary_GYT_FR_56',
  'approved_thesis_report_GYT_FR_16', 'free_advising_certificate', 'sufficiency_work',
  'sufficiency_report_GYT_FR_21', 'GYT_FR_44', 'GYT_FR_64', 'GYT_FR_46', 'GYT_FR_13', 'other'
);

CREATE TABLE proposal_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES proposal(id),
  user_id uuid NOT NULL REFERENCES app_user(id),
  role text NOT NULL CHECK (role IN ('reviewer', 'advisor', 'jury')),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  UNIQUE (proposal_id, user_id, role, assigned_at)
);
CREATE INDEX proposal_assignments_inbox ON proposal_assignments(user_id, role, ended_at);

CREATE TABLE workflow_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES proposal(id),
  uploaded_by uuid NOT NULL REFERENCES app_user(id),
  kind workflow_document_kind NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  object_key text NOT NULL,
  file_name text NOT NULL,
  content_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  sha256 char(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  supersedes_id uuid REFERENCES workflow_documents(id),
  UNIQUE (proposal_id, kind, version),
  UNIQUE (object_key)
);

CREATE TABLE review_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES proposal(id),
  reviewer_id uuid NOT NULL REFERENCES app_user(id),
  verdict review_verdict NOT NULL,
  general_observations text,
  report_document_id uuid REFERENCES workflow_documents(id),
  official_form_document_id uuid REFERENCES workflow_documents(id),
  decided_at timestamptz NOT NULL DEFAULT now(),
  review_due_at timestamptz,
  CHECK (verdict <> 'approved_with_observations' OR length(trim(coalesce(general_observations, ''))) > 0)
);
CREATE INDEX review_history ON review_evaluations(proposal_id, decided_at DESC);

CREATE TABLE advising_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES proposal(id),
  advisor_id uuid NOT NULL REFERENCES app_user(id),
  kind advising_kind NOT NULL,
  started_at date NOT NULL,
  ends_at date NOT NULL,
  completed_at date,
  project_report_document_id uuid REFERENCES workflow_documents(id),
  summary_document_id uuid REFERENCES workflow_documents(id),
  approved_thesis_report_id uuid REFERENCES workflow_documents(id),
  free_certificate_id uuid REFERENCES workflow_documents(id),
  sufficiency_report_id uuid REFERENCES workflow_documents(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > started_at),
  CHECK ((kind = 'individual' AND ends_at <= started_at + interval '12 months') OR
         (kind = 'free' AND ends_at <= started_at + interval '6 months') OR kind = 'workshop')
);
CREATE INDEX advising_inbox ON advising_cases(advisor_id, completed_at, ends_at);

CREATE TABLE advising_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES advising_cases(id),
  scheduled_at timestamptz NOT NULL,
  meeting_type text NOT NULL CHECK (meeting_type IN ('virtual', 'in_person')),
  activity text NOT NULL,
  observations text,
  state advising_session_state NOT NULL DEFAULT 'scheduled',
  result session_result,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((state = 'completed') = (completed_at IS NOT NULL)),
  CHECK (state <> 'completed' OR result IS NOT NULL)
);
CREATE INDEX advising_calendar ON advising_sessions(scheduled_at, state);

CREATE TABLE jury_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES proposal(id),
  juror_id uuid NOT NULL REFERENCES app_user(id),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (proposal_id, juror_id)
);

CREATE TABLE jury_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES proposal(id),
  juror_id uuid NOT NULL REFERENCES app_user(id),
  verdict jury_verdict NOT NULL,
  observations text,
  grounds text,
  form_44_document_id uuid REFERENCES workflow_documents(id),
  form_46_document_id uuid REFERENCES workflow_documents(id),
  decided_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((verdict = 'observed' AND length(trim(coalesce(observations, ''))) > 0) OR verdict <> 'observed'),
  CHECK ((verdict = 'unfavorable' AND length(trim(coalesce(grounds, ''))) > 0) OR verdict <> 'unfavorable')
);
CREATE INDEX jury_review_history ON jury_reviews(proposal_id, decided_at DESC);

CREATE TABLE reconsideration_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES proposal(id),
  requested_by uuid NOT NULL REFERENCES app_user(id),
  advisor_endorsement_document_id uuid NOT NULL REFERENCES workflow_documents(id),
  requested_at timestamptz NOT NULL DEFAULT now(),
  decision text CHECK (decision IN ('pending', 'accepted', 'denied')) NOT NULL DEFAULT 'pending',
  decided_at timestamptz,
  UNIQUE (proposal_id)
);

CREATE TABLE defenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES proposal(id),
  scheduled_at timestamptz NOT NULL,
  venue text,
  result defense_result,
  rescheduled_once boolean NOT NULL DEFAULT false,
  form_13_document_id uuid REFERENCES workflow_documents(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE defense_attendance (
  defense_id uuid NOT NULL REFERENCES defenses(id),
  user_id uuid NOT NULL REFERENCES app_user(id),
  attendee_type text NOT NULL CHECK (attendee_type IN ('juror', 'student')),
  present boolean NOT NULL,
  marked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (defense_id, user_id)
);
CREATE TABLE defense_juror_scores (
  defense_id uuid NOT NULL REFERENCES defenses(id),
  juror_id uuid NOT NULL REFERENCES app_user(id),
  observations text,
  score numeric(5,2),
  PRIMARY KEY (defense_id, juror_id)
);

CREATE TABLE workflow_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES proposal(id),
  actor_id uuid REFERENCES app_user(id),
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workflow_events_history ON workflow_events(proposal_id, occurred_at DESC);
```

**Constraints que requieren transacción de aplicación:** verificar Bachiller y pago antes de remitir documentos a Grados y Títulos; exigir documentos obligatorios antes de iniciar asesoría de tesis, cerrar asesoría o emitir formatos; limitar una reconsideración; validar los 20 días hábiles; validar 5 días calendario y aval del asesor; validar pago adicional del 30 % para NSP y el pago del derecho cuando corresponda. Las comprobaciones de tipo de archivo, virus, tamaño y hash van en el servicio de carga. Las restricciones con datos de otras tablas no se implementan con `CHECK` SQL.

## API REST

Todas las rutas requieren sesión autenticada. El servidor deriva el usuario y perfil de la sesión; no acepta `userId` como autoridad enviada por el cliente. Respuestas de bloqueo usan `409 Conflict` y un código estable en `code`.

| Método y ruta | Uso y controles |
|---|---|
| `GET /api/v1/reviewer/assignments?status=&page=&pageSize=` | Bandeja del revisor autenticado, paginada. |
| `GET /api/v1/proposals/{id}/review-context` | Datos del tesista, propuesta, historial y plazos; exige asignación vigente. |
| `POST /api/v1/proposals/{id}/reviews` | Registra veredicto, observaciones y documentos. Requiere observación en aprobación observada/rechazo según política; crea evento y notificación transaccionales. |
| `POST /api/v1/proposals/{id}/reviews/{reviewId}/issue-form-74` | Emite GYT-FR-74 usando plantilla versionada; solo con evaluación vigente completa. |
| `GET /api/v1/advisor/cases` | Casos asignados al asesor autenticado. |
| `POST /api/v1/advisor/cases/{id}/sessions` | Programa sesión. Para etapa tesis exige carta CIEI y permiso institucional o GYT-FR-65 verificados. Envía notificación al tesista. |
| `PATCH /api/v1/advisor/sessions/{id}` | Registra actividad, observaciones y aprobado/observado; notifica al tesista al cerrar. |
| `POST /api/v1/advisor/cases/{id}/complete-project` | Cierra asesoría de proyecto y emite informe dirigido a EP. |
| `POST /api/v1/advisor/cases/{id}/issue-summary` | Emite GYT-FR-56 solo si están cargados informe de IA y similitud Turnitin. |
| `POST /api/v1/advisor/cases/{id}/issue-thesis-report` | Emite GYT-FR-16 cuando la tesis y requisitos estén completos. |
| `POST /api/v1/advisor/cases/{id}/issue-free-certificate` | Solo tipo gratuita, dentro de 6 meses, resumen emitido y registro académico Bachiller. |
| `POST /api/v1/advisor/cases/{id}/submit-sufficiency-work` | Registra título y trabajo final para modalidad taller. |
| `POST /api/v1/advisor/cases/{id}/issue-sufficiency-report` | GYT-FR-21 requiere trabajo aprobado y taller culminado. |
| `GET /api/v1/jury/assignments` | Sustentaciones y evaluaciones asignadas al jurado autenticado. |
| `POST /api/v1/proposals/{id}/jury-reviews` | GYT-FR-44/veredicto: observación requiere detalle; desaprobatorio requiere fundamentos. |
| `POST /api/v1/proposals/{id}/observation-lifts/decision` | Aprueba revisión levantada solo si tesis actualizada, similitud, IA y GYT-FR-64 están verificados; emite GYT-FR-46. |
| `POST /api/v1/proposals/{id}/reconsiderations` | Solo una vez, dentro de 5 días calendario y con aval de asesor. Repetición se rechaza con `RECONSIDERATION_ALREADY_USED`. |
| `GET /api/v1/defenses/{id}` | Consulta horario, lugar, jurado, asistencia y resultado. |
| `PUT /api/v1/defenses/{id}/attendance/{userId}` | Marca asistencia solo para participante asignado y antes del cierre del acta. |
| `POST /api/v1/defenses/{id}/result` | NSP requiere comprobante de pago del 30 %; aprobados emiten GYT-FR-13; desaprobado permite una reprogramación dentro de un año y tras pagar. |
| `POST /api/v1/documents` | Carga privada, validación de MIME real/tamaño/malware y metadatos. |
| `GET /api/v1/proposals/{id}/documents/{documentId}/download` | Verifica permiso por asignación/rol y registra descarga. |
| `GET /api/v1/notificaciones` | Notificaciones del usuario autenticado; soporte de leído/no leído. |

### Ejemplo de evaluación de revisión

```json
{
  "verdict": "approved_with_observations",
  "generalObservations": "Precisar la población de estudio y el instrumento.",
  "reportDocumentId": "c2b2...",
  "supportingDocumentIds": []
}
```

Errores de dominio sugeridos: `ADVISOR_NOT_ASSIGNED`, `REVIEWER_NOT_ASSIGNED`, `JURY_NOT_ASSIGNED`, `REQUIRED_DOCUMENTS_MISSING`, `ETHICS_APPROVAL_REQUIRED`, `DEADLINE_EXPIRED`, `BACHELOR_STATUS_REQUIRED`, `PAYMENT_REQUIRED`, `FORM_PREREQUISITE_MISSING`, `RECONSIDERATION_ALREADY_USED`, `RESCHEDULE_ALREADY_USED`. El cuerpo incluye `message`, `code`, `details` y `traceId`.

## Componentes Angular

Mantener Angular standalone y reemplazar las filas ficticias de `RevisionesPage`, `ActasPage` y `DefensaPage` por páginas por perfil. No usar `TesistasPage` como superficie de edición del revisor: el autor de la propuesta no debe poder cambiar su veredicto.

```text
features/workflow/
  models/workflow.models.ts
  data-access/workflow-api.service.ts
  shared/document-upload.component.ts
  shared/status-badge.component.ts
  reviewer/reviewer-inbox.page.ts
  reviewer/review-detail.page.ts
  advisor/advisor-cases.page.ts
  advisor/advising-case-detail.page.ts
  advisor/advising-session-form.component.ts
  jury/jury-inbox.page.ts
  jury/jury-review.page.ts
  jury/defense-detail.page.ts
```

Tipos compartidos para iniciar la integración:

```ts
export type ReviewVerdict = 'approved_with_observations' | 'approved' | 'rejected';
export type MeetingType = 'virtual' | 'in_person';
export type WorkflowDocumentKind =
  | 'review_report' | 'GYT_FR_74' | 'ethics_letter' | 'institution_permission' | 'GYT_FR_65'
  | 'updated_thesis' | 'turnitin_ai' | 'turnitin_similarity' | 'GYT_FR_56' | 'GYT_FR_16'
  | 'free_advising_certificate' | 'sufficiency_work' | 'GYT_FR_21' | 'GYT_FR_44' | 'GYT_FR_64'
  | 'GYT_FR_46' | 'GYT_FR_13';

export interface WorkflowDocument {
  id: string;
  kind: WorkflowDocumentKind;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  version: number;
  createdAt: string;
  downloadUrl?: string; // URL temporal emitida por API; nunca guardar credenciales aquí.
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface DomainError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  traceId: string;
}
```

```ts
@Injectable({ providedIn: 'root' })
export class WorkflowApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1';

  reviewerAssignments(page = 1, pageSize = 20) {
    return this.http.get<Page<ReviewAssignment>>(`${this.base}/reviewer/assignments`, {
      params: { page, pageSize },
    });
  }

  reviewContext(proposalId: string) {
    return this.http.get<ReviewContext>(`${this.base}/proposals/${proposalId}/review-context`);
  }

  submitReview(proposalId: string, body: CreateReviewRequest) {
    return this.http.post<ReviewEvaluation>(`${this.base}/proposals/${proposalId}/reviews`, body);
  }

  advisorCases() {
    return this.http.get<AdvisorCase[]>(`${this.base}/advisor/cases`);
  }

  juryAssignments() {
    return this.http.get<JuryAssignment[]>(`${this.base}/jury/assignments`);
  }
}
```

La pantalla de revisión debe mostrar resumen completo del tesista/propuesta, historial, fecha límite, carga del informe, veredicto y observaciones; deshabilitar el envío si la observación requerida falta y mostrar errores `409` devueltos por el servidor. La asesoría debe exponer agenda, sesiones, documentos faltantes y acciones de emisión según prerrequisitos. Jurado debe separar evaluación previa, levantamiento, reconsideración y defensa. Las tablas deben consumir `Page<T>` con búsqueda y paginación de servidor.

## Reglas de calendario y control

- Asesoría: vencimiento calculado por servidor desde el inicio; individual hasta 12 meses y gratuita hasta 6. Una tarea programada marca vencimientos y notifica; las mutaciones también recalculan el vencimiento para no depender del cron.
- Observaciones de jurado: persistir fecha de notificación y fecha límite calculada excluyendo fines de semana y feriados oficiales; el calendario de feriados debe ser parametrizable y auditable.
- Reconsideración: definir expresamente calendario de 5 días como calendario o hábil con la oficina académica. El requerimiento dice “5 días”; este diseño usa calendario hasta confirmación institucional.
- Notificaciones no equivalen a correos: guardar evento/notificación durable y procesar correo en cola con reintentos.
- Toda transición se ejecuta en una transacción con control de versión (`ETag`/`If-Match` o `row_version`) para evitar que dos revisores sobrescriban el resultado.

## Pendientes para despliegue

1. Confirmar el backend institucional, motor SQL, entidades reales de usuario/propuesta/pagos y proveedor de archivos.
2. Confirmar definiciones institucionales de plazos hábiles, documentos válidos y reglas de envío de GYT-FR-74/13/21/16/56/44/46/64/65.
3. Incorporar guards de perfil en Angular como ayuda de navegación; la autorización efectiva corresponde al backend.
4. Conectar los componentes a endpoints autenticados y retirar los datos de demostración/localStorage para estas operaciones.

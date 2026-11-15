import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { JsonObject, SessionQuestionAnswer, SessionQuestionTarget, SessionQuestionView } from '@/types/session-question';
import { sessionQuestionKey, type QuestionSubmitIssue } from '@/plugins/chat/useSessionQuestions';
import { CHAT_LAYOUT_TOKENS } from '@/plugins/chat/chat-layout-tokens';

type FormField = { name: string; type: 'string' | 'boolean' | 'number' | 'integer'; title: string; description?: string; required: boolean; values?: string[] };
function formFields(schema: JsonObject | undefined): FormField[] | null {
  if (!schema || schema.type !== 'object' || !schema.properties || typeof schema.properties !== 'object' || Array.isArray(schema.properties)
    || Object.keys(schema).some((key) => !['type', 'properties', 'required', 'title', 'description'].includes(key))) return null;
  const properties = schema.properties;
  const required = schema.required ?? [];
  if (!Array.isArray(required) || !required.every((key) => typeof key === 'string' && Object.hasOwn(properties, key))) return null;
  const fields: FormField[] = [];
  for (const [name, field] of Object.entries(properties)) {
    if (!field || typeof field !== 'object' || Array.isArray(field)
      || Object.keys(field).some((key) => !['type', 'title', 'description', 'enum'].includes(key))
      || !['string', 'boolean', 'number', 'integer'].includes(String(field.type))
      || (field.title !== undefined && typeof field.title !== 'string')
      || (field.description !== undefined && typeof field.description !== 'string')
      || (field.enum !== undefined && (field.type !== 'string' || !Array.isArray(field.enum) || !field.enum.every((value) => typeof value === 'string')))) return null;
    fields.push({ name, type: field.type as FormField['type'], title: typeof field.title === 'string' ? field.title : name,
      required: required.includes(name), ...(typeof field.description === 'string' ? { description: field.description } : {}),
      ...(Array.isArray(field.enum) ? { values: field.enum as string[] } : {}) });
  }
  return fields;
}
const BUTTON = 'inline-flex h-8 items-center justify-center rounded-full px-3 text-xs font-medium hover:bg-muted disabled:opacity-45';
const INPUT = 'w-full rounded-lg border border-border/60 bg-background px-2 py-1.5 text-sm';

type Props = {
  questions: SessionQuestionView[];
  confirmed: boolean;
  loadFailed: boolean;
  submitIssue: QuestionSubmitIssue | null;
  submittingId: string | null;
  onRefresh: () => void;
  onRespond: (target: SessionQuestionTarget, answer: SessionQuestionAnswer) => Promise<void>;
};
export function SessionQuestionDock({ questions, confirmed, loadFailed, submitIssue, submittingId, onRefresh, onRespond }: Props) {
  const { t } = useTranslation('chat');
  const [activeId, setActiveId] = useState<string | null>(null);
  const index = activeId === null ? 0 : Math.max(0, questions.findIndex((question) => sessionQuestionKey(question.target) === activeId));
  const record = questions[index];
  const questionKey = record ? sessionQuestionKey(record.target) : null;
  const busy = submittingId !== null;
  const issue = submitIssue && (submitIssue.questionKey === questionKey
    || !questions.some((question) => sessionQuestionKey(question.target) === submitIssue.questionKey)) ? submitIssue : null;
  const warning = issue?.message ?? (loadFailed ? 'questions.loadFailed' : null);
  const status = warning ?? (record && !confirmed && !busy ? 'questions.confirming' : null);
  if (!record && !status) return null;
  return <>
    {record ? <div className={CHAT_LAYOUT_TOKENS.inputPanel} data-chat-composer-wheel-local="true">
      {questions.length > 1 && <div role="group" aria-label={t('questions.switchRequest')} className="flex shrink-0 items-center justify-end gap-1 px-3.5 pt-2.5">
        <button type="button" className={BUTTON} disabled={index === 0} onClick={() => setActiveId(sessionQuestionKey(questions[index - 1].target))}>{t('questions.previousRequest')}</button>
        <span>{index + 1}/{questions.length}</span>
        <button type="button" className={BUTTON} disabled={index === questions.length - 1} onClick={() => setActiveId(sessionQuestionKey(questions[index + 1].target))}>{t('questions.nextRequest')}</button>
      </div>}
      <SessionQuestionForm key={questionKey} record={record} disabled={!confirmed || busy} submitting={busy && submittingId === questionKey} onRespond={onRespond} />
    </div> : null}
    <div className={CHAT_LAYOUT_TOKENS.inputBannerItem}>
      {status ? <span role="status" className={`min-w-0 flex-1 break-words ${warning ? 'text-destructive' : 'text-muted-foreground'}`}>{t(status)}</span> : null}
      <button type="button" className={`${BUTTON} ml-auto shrink-0`} disabled={busy} onClick={onRefresh}>{t('common:actions.refresh')}</button>
    </div>
  </>;
}
function SessionQuestionForm({ record, disabled, submitting, onRespond }: {
  record: Pick<SessionQuestionView, 'target' | 'request'>;
  disabled: boolean;
  submitting: boolean;
  onRespond: Props['onRespond'];
}) {
  const { t } = useTranslation('chat');
  const id = useId();
  const [invalid, setInvalid] = useState(false);
  const request = record.request;
  const fields = request.type === 'elicitationForm' ? formFields(request.requestedSchema) : null;
  const send = (answer: SessionQuestionAnswer) => {
    setInvalid(false);
    void onRespond(record.target, answer);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;
    const data = new FormData(event.currentTarget);
    if (request.type === 'askUserQuestion') {
      const entries = request.questions.map((question, index) => {
        const selected = data.getAll(`answer:${index}`).map(String);
        const other = String(data.get(`other:${index}`) ?? '').trim();
        return [question.question, other ? question.multiSelect ? [...selected, other].join(', ') : other : selected.join(', ')] as const;
      });
      if (request.questions.some((_, index) => data.getAll(`answer:${index}`).length === 0 && !String(data.get(`other:${index}`) ?? '').trim())) {
        setInvalid(true);
        return;
      }
      const answers = Object.fromEntries(entries);
      const annotations = Object.fromEntries(request.questions.flatMap((question, index) => {
        const preview = question.options.find((option) => option.label === answers[question.question])?.preview;
        const notes = String(data.get(`notes:${index}`) ?? '').trim();
        return preview || notes ? [[question.question, { ...(preview ? { preview } : {}), ...(notes ? { notes } : {}) }]] : [];
      }));
      void send({ type: 'askUserQuestion', answer: { action: 'answer', answers, ...(Object.keys(annotations).length ? { annotations } : {}) } });
    } else if (request.type === 'elicitationForm' && fields) {
      const content = Object.fromEntries(fields.flatMap((field, index) => {
        const value = String(data.get(`field:${index}`) ?? '');
        return value === '' && !field.required ? [] : [[field.name, field.type === 'boolean' ? value === 'true'
          : field.type === 'number' || field.type === 'integer' ? Number(value) : value]];
      }));
      void send({ type: 'elicitation', action: 'accept', content });
    } else if (request.type === 'elicitationUrl') void send({ type: 'elicitation', action: 'accept' });
  };
  return <form onSubmit={submit} className="flex min-h-0 flex-auto flex-col">
    <div className={`${CHAT_LAYOUT_TOKENS.inputPanelBody} grid gap-3`} data-chat-composer-wheel-local="true">
      <fieldset disabled={disabled} className="grid min-w-0 gap-3">
        {request.type === 'askUserQuestion' ? request.questions.map((question, index) => <fieldset key={question.question} className="grid gap-2">
          <legend className="whitespace-pre-wrap break-words font-medium">{question.header && <span className="mr-2 text-xs text-muted-foreground">{question.header}</span>}{question.question}</legend>
          {question.options.map((option) => <label key={option.label} className="flex items-start gap-2 rounded-lg border border-border/50 p-2">
            <input type={question.multiSelect ? 'checkbox' : 'radio'} name={`answer:${index}`} value={option.label} className="mt-1" />
            <span className="min-w-0 whitespace-pre-wrap break-words"><strong className="font-medium">{option.label}</strong><small className="block text-muted-foreground">{option.description}</small>
              {option.preview !== undefined && <pre className="mt-1 whitespace-pre-wrap break-words text-xs">{option.preview}</pre>}</span>
          </label>)}
          <label htmlFor={`${id}:other:${index}`} className="text-xs text-muted-foreground">{t('questions.otherAnswer')}</label>
          <textarea id={`${id}:other:${index}`} name={`other:${index}`} rows={1} className={INPUT} />
          <label htmlFor={`${id}:notes:${index}`} className="text-xs text-muted-foreground">补充说明（可选）</label>
          <textarea id={`${id}:notes:${index}`} name={`notes:${index}`} rows={1} className={INPUT} />
        </fieldset>) : <>
          <div className="text-xs text-muted-foreground">{request.mcpServerName}</div>
          <p className="whitespace-pre-wrap break-words">{request.message}</p>
          {request.type === 'elicitationUrl' ? <>
            <p className="select-text break-all">{request.url}</p>
            <p className="text-xs text-muted-foreground">请在浏览器中完成流程；继续仅发送接受响应，不代表流程已完成。</p>
          </> : fields === null ? <p className="text-xs text-muted-foreground">此表单格式暂不支持，可拒绝或取消。</p> : fields.map((field, index) => <label key={field.name} className="grid gap-1">
            <span>{field.title}{field.required ? ' *' : ''}</span>
            {field.description && <small className="text-muted-foreground">{field.description}</small>}
            {field.values || field.type === 'boolean' ? <select name={`field:${index}`} required={field.required} className={INPUT} defaultValue="">
              <option value="" disabled={field.required}>请选择</option>
              {field.type === 'boolean' ? <><option value="true">是</option><option value="false">否</option></>
                : field.values?.map((value) => <option key={value} value={value}>{value}</option>)}
            </select> : <input name={`field:${index}`} className={INPUT} required={field.required}
              type={field.type === 'number' || field.type === 'integer' ? 'number' : 'text'} step={field.type === 'integer' ? 1 : 'any'} />}
          </label>)}
        </>}
      </fieldset>
    </div>
    <div className={`${CHAT_LAYOUT_TOKENS.inputPanelFooter} grid gap-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={BUTTON} disabled={disabled} onClick={() => void send(request.type === 'askUserQuestion'
          ? { type: 'askUserQuestion', answer: { action: 'decline', message: 'User declined to answer' } }
          : { type: 'elicitation', action: 'decline' })}>拒绝</button>
        {request.type !== 'askUserQuestion' && <button type="button" className={BUTTON} disabled={disabled} onClick={() => void send({ type: 'elicitation', action: 'cancel' })}>取消</button>}
        <button type="submit" className={`${BUTTON} ml-auto bg-muted`} disabled={disabled || (request.type === 'elicitationForm' && fields === null)}>
          {t(submitting ? 'questions.submitting' : 'questions.submit')}
        </button>
      </div>
      {invalid ? <p role="status" className="text-xs text-destructive">{t('questions.answerRequired')}</p> : null}
    </div>
  </form>;
}

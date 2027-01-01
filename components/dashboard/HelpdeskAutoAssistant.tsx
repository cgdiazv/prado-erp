'use client';

import { useMemo, useState } from 'react';
import { findHowToMatchesByLocale, getHowToPlaybooks, type HowToPlaybook } from '@/lib/helpdeskHowTo';

type HelpdeskAutoAssistantProps = {
  locale?: string;
};

function buildSubscriberReply(question: string, matches: HowToPlaybook[], isEs: boolean) {
  if (!question.trim()) return '';

  if (matches.length === 0) {
    return isEs
      ? 'No se encontro una guia exacta todavia. Agrega la pantalla en la que estas y la accion que intentabas para obtener pasos mas precisos.'
      : 'No exact guide was found yet. Add the screen you are on and the action you were trying to complete to get more precise steps.';
  }

  const top = matches[0];

  return isEs
    ? `Aqui va la forma mas rapida de hacerlo:\n\n${top.quickReply}\n\nPara mayor precision, incluye la pantalla exacta y el resultado esperado.`
    : `Here is the quickest way to do it:\n\n${top.quickReply}\n\nFor more precise guidance, include the exact screen and expected result.`;
}

export default function HelpdeskAutoAssistant({ locale = 'en' }: HelpdeskAutoAssistantProps) {
  const isEs = locale.toLowerCase().startsWith('es');
  const [question, setQuestion] = useState('');
  const [submittedQuestion, setSubmittedQuestion] = useState('');
  const playbooks = useMemo(() => getHowToPlaybooks(locale), [locale]);

  const matches = useMemo(() => {
    const source = submittedQuestion || question;
    return findHowToMatchesByLocale(source, locale, 4);
  }, [question, submittedQuestion, locale]);

  const suggestedReply = useMemo(
    () => buildSubscriberReply(submittedQuestion || question, matches, isEs),
    [question, submittedQuestion, matches, isEs]
  );

  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {isEs ? 'Asistente de ayuda' : 'Help Assistant'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {isEs
              ? 'Escribe tu pregunta en lenguaje simple para ver las guias mas utiles con pasos sugeridos.'
              : 'Ask in plain language to see the most useful guides with recommended steps.'}
          </p>
        </div>

        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmittedQuestion(question.trim());
          }}
        >
          <textarea
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            rows={4}
            required
            placeholder={
              isEs
                ? 'Ejemplo: Programar un trabajo y asignar un vehículo'
                : 'Example: Schedule a Job and assign a Vehicle'
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-2xs focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              {isEs ? 'Buscar ayuda' : 'Find guidance'}
            </button>
            <button
              type="button"
              onClick={() => {
                setQuestion('');
                setSubmittedQuestion('');
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              {isEs ? 'Limpiar' : 'Clear'}
            </button>
          </div>
        </form>
      </div>

      {submittedQuestion ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {isEs ? 'Guia sugerida' : 'Suggested guidance'}
            </h3>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <pre className="whitespace-pre-wrap text-xs text-slate-700 font-sans">{suggestedReply}</pre>
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    void navigator.clipboard.writeText(suggestedReply);
                  }
                }}
                className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {isEs ? 'Copiar guia' : 'Copy guidance'}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {isEs ? 'Guias mas relevantes' : 'Best matching guides'}
            </h3>
            {matches.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isEs
                  ? 'No encontramos una guia exacta. Prueba palabras clave como cliente, programar, cotización, factura, importar o equipo.'
                  : 'No direct guide match found. Try keywords like customer, schedule, quote, invoice, import, or team.'}
              </p>
            ) : (
              <ul className="space-y-2">
                {matches.map((match) => (
                  <li key={match.slug} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                    <p className="text-xs font-semibold text-slate-900">{match.title}</p>
                    <p className="mt-1 text-xs text-slate-600">{match.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          {isEs ? 'Todas las guias practicas' : 'All How-To Guides'}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {playbooks.map((playbook) => (
            <article key={playbook.slug} className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <p className="text-xs font-semibold text-slate-900">{playbook.title}</p>
              <p className="mt-1 text-xs text-slate-600">{playbook.summary}</p>
              <ol className="mt-2 space-y-1 list-decimal list-inside text-xs text-slate-700">
                {playbook.steps.slice(0, 3).map((step, index) => (
                  <li key={`${playbook.slug}-${index}`}>{step}</li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

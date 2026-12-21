import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button, Card, IconButton, Loading, TextField } from '../ui'
import { Checkbox, EditorPage, RowTools } from './kit'
import { moved, useEditor } from './hooks'

interface ChoiceForm { id?: number; text: string; is_correct: boolean }
interface QuestionForm { id?: number; text: string; explanation: string; choices: ChoiceForm[] }
interface QuizForm { id?: number; title: string; description: string; topic_name: string; questions: QuestionForm[] }

const newQuestion = (): QuestionForm => ({ text: '', explanation: '', choices: [{ text: '', is_correct: true }, { text: '', is_correct: false }] })
const EMPTY: QuizForm = { title: '', description: '', topic_name: '', questions: [newQuestion()] }

export default function QuizEditor() {
  const { id } = useParams()
  const editor = useEditor<QuizForm>({
    endpoint: '/api/quizzes/manage/quizzes/', id, empty: EMPTY, invalidate: ['quizzes', 'quiz', 'dashboard'],
    done: (saved) => (saved ? `/peripatos/quizzes/${saved.id}` : '/peripatos/quizzes'),
  })
  const [draft, setForm] = useState<QuizForm | null>(null)
  const form = draft ?? editor.initial ?? null

  if (editor.loadError) throw editor.loadError
  if (!form) return <Loading />
  const set = (patch: Partial<QuizForm>) => setForm({ ...form, ...patch })
  const setQuestions = (questions: QuestionForm[]) => set({ questions })
  const setQuestion = (index: number, patch: Partial<QuestionForm>) => setQuestions(form.questions.map((q, i) => (i === index ? { ...q, ...patch } : q)))

  return (
    <EditorPage
      back={{ to: id ? `/peripatos/quizzes/${id}` : '/peripatos/quizzes', label: 'Cuestionarios' }}
      title={id ? 'Editar cuestionario' : 'Nuevo cuestionario'}
      subtitle="Marca la respuesta o respuestas correctas de cada pregunta."
      onSubmit={() => editor.save.mutate(form)}
      saving={editor.save.isPending}
      error={editor.save.error ?? editor.remove.error}
      onDelete={id ? () => editor.remove.mutate() : undefined}
      deleteLabel="¿Borrar este cuestionario y todos sus intentos?"
    >
      <Card>
        <div className="nt-form">
          <div className="nt-form-row">
            <TextField label="Título" required value={form.title} onChange={(e) => set({ title: e.target.value })} />
            <TextField label="Tema" hint="Agrupa los cuestionarios. Se crea si no existe." value={form.topic_name} onChange={(e) => set({ topic_name: e.target.value })} />
          </div>
          <TextField label="Descripción" multiline rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} />
        </div>
      </Card>

      <ol className="pt-edit-list">
        {form.questions.map((question, qi) => (
          <li key={question.id ?? `new-${qi}`} className="pt-edit-item">
            <div className="pt-edit-item-head">
              <strong>Pregunta {qi + 1}</strong>
              <RowTools index={qi} count={form.questions.length} label={`la pregunta ${qi + 1}`}
                move={(from, to) => setQuestions(moved(form.questions, from, to))}
                remove={(index) => setQuestions(form.questions.filter((_, i) => i !== index))} />
            </div>
            <TextField label="Enunciado" required multiline rows={2} value={question.text} onChange={(e) => setQuestion(qi, { text: e.target.value })} />
            {question.choices.map((choice, ci) => (
              <div key={choice.id ?? `new-${ci}`} className="pt-edit-choice">
                <Checkbox label="Correcta" checked={choice.is_correct}
                  onChange={(checked) => setQuestion(qi, { choices: question.choices.map((c, i) => (i === ci ? { ...c, is_correct: checked } : c)) })} />
                <TextField aria-label={`Respuesta ${ci + 1}`} placeholder={`Respuesta ${ci + 1}`} required value={choice.text}
                  onChange={(e) => setQuestion(qi, { choices: question.choices.map((c, i) => (i === ci ? { ...c, text: e.target.value } : c)) })} />
                <IconButton icon="x" label={`Quitar la respuesta ${ci + 1}`} disabled={question.choices.length <= 2}
                  onClick={() => setQuestion(qi, { choices: question.choices.filter((_, i) => i !== ci) })} />
              </div>
            ))}
            <Button size="sm" variant="ghost" icon="plus" className="pt-edit-add"
              onClick={() => setQuestion(qi, { choices: [...question.choices, { text: '', is_correct: false }] })}>Añadir respuesta</Button>
            <TextField label="Explicación (opcional)" hint="Se muestra al corregir." multiline rows={2} value={question.explanation} onChange={(e) => setQuestion(qi, { explanation: e.target.value })} />
          </li>
        ))}
      </ol>
      <Button icon="plus" className="pt-edit-add" onClick={() => setQuestions([...form.questions, newQuestion()])}>Añadir pregunta</Button>
    </EditorPage>
  )
}

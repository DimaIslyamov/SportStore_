import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button, Input } from '../../ui/primitives'
import { fieldError, textValue } from '../account/form-data'
import { useAuth } from '../account/session'
import { useCatalogRequest } from '../catalog/api'
import { changedFields, useManagerAction } from './manager-data'
import type { CategoryRecord } from './manager-data'
import { ActionFeedback, ActiveField, ManagerDescription, ManagerRead, ManagerSelect, ManagerTitle } from './manager-ui'

type Reference = Omit<CategoryRecord, 'parent'> & { parent?: number | null }

export function ManagerReferences({ kind }: { kind: 'categories' | 'brands' }) {
  const { request } = useAuth()
  const { state, retry } = useCatalogRequest<Reference[]>(`${kind}/`)
  const [selected, setSelected] = useState<Reference | null>(null)
  const [parent, setParent] = useState<number | null>(null)
  const action = useManagerAction()
  const category = kind === 'categories'
  const name = category ? 'category' : 'brand'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const editable = {
      name: textValue(form, 'name').trim(),
      description: textValue(form, 'description'),
      is_active: form.has('is_active'),
      ...(category ? { parent } : {}),
    }
    void action.run(async () => {
      const json = selected ? changedFields(selected, editable) : { ...editable, slug: textValue(form, 'slug').trim() }
      if (!Object.keys(json).length) return 'No changes to save.'
      const path = selected ? `${kind}/${selected.id}/` : `${kind}/`
      const { data } = await request<Reference>(path, { method: selected ? 'PATCH' : 'POST', json })
      if (!data) throw new Error('Expected the saved reference.')
      setSelected(data)
      setParent(data.parent ?? null)
      retry()
      return `${category ? 'Category' : 'Brand'} saved.`
    })
  }

  const options = state.status === 'success' ? state.data.filter((entry) => entry.id !== selected?.id) : []

  return <>
    <ManagerTitle title={category ? 'Categories' : 'Brands'} />
    <p className="muted">The public list shows active records. An inactive record may disappear from the list.</p>
    <div className="manager-columns">
      <section className="account-panel manager-stack" aria-label={`Available ${kind}`}>
        <Button className="button-secondary" disabled={action.busy} onClick={() => {
          action.reset()
          setSelected(null)
          setParent(null)
        }}>New {name}</Button>
        <ManagerRead state={state} retry={retry} empty={`No active ${kind} yet.`}>{(rows) => (
          <ul className="manager-list">{rows.map((entry) => (
            <li key={entry.id}>
              <div><strong>{entry.name}</strong><p className="muted">{entry.slug}
                {entry.parent && ` · ${rows.find((parent) => parent.id === entry.parent)?.name ?? `Parent #${entry.parent}`}`}</p></div>
              <Button className="button-secondary" disabled={action.busy} aria-label={`Edit ${entry.name}`}
                onClick={() => {
                  action.reset()
                  setSelected(entry)
                  setParent(entry.parent ?? null)
                }}>Edit</Button>
            </li>
          ))}</ul>
        )}</ManagerRead>
      </section>
      <form className="account-panel manager-stack" onSubmit={submit} aria-labelledby="reference-form-title">
        <h2 className="account-section-title" id="reference-form-title">{selected ? `Edit ${name}` : `Create ${name}`}</h2>
        <ActionFeedback action={action} fallback={`Could not save this ${name}.`} />
        <fieldset className="account-fields" disabled={action.busy} key={JSON.stringify(selected)}>
          <Input id="reference-name" name="name" label="Name" maxLength={150} required defaultValue={selected?.name}
            error={fieldError(action.error, 'name')} />
          <Input id="reference-slug" name="slug" label="Slug" maxLength={100} required readOnly={!!selected}
            defaultValue={selected?.slug} error={fieldError(action.error, 'slug')} />
          {category && <ManagerSelect label="Parent category" name="parent" error={action.error} value={parent ?? ''}
            onChange={(event) => setParent(event.target.value ? Number(event.target.value) : null)}>
            <option value="">No parent</option>
            {parent && !options.some((entry) => entry.id === parent) && (
              <option value={parent}>Current parent #{parent}</option>
            )}
            {options.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </ManagerSelect>}
          <ManagerDescription error={action.error} value={selected?.description} />
          <ActiveField error={action.error} active={selected?.is_active} />
        </fieldset>
        <Button type="submit" disabled={action.busy}>{action.busy ? 'Saving…' : `Save ${name}`}</Button>
      </form>
    </div>
  </>
}

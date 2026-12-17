import type { CatalogReference, Category } from './api'

type CategoryNode = Category & { children: CategoryNode[] }

export function referenceLabels(items: CatalogReference[]) {
  const counts = new Map<string, number>()
  for (const { name } of items) {
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }

  return new Map(items.map(({ id, name, slug }) => [
    id, counts.get(name) === 1 ? name : `${name} (${slug})`,
  ]))
}

export function categoryTree(categories: Category[]): CategoryNode[] {
  const nodes = new Map<number, CategoryNode>(
    categories.map((category) => [category.id, { ...category, children: [] }]),
  )
  const roots: CategoryNode[] = []

  for (const node of nodes.values()) {
    const parent = node.parent === null ? undefined : nodes.get(node.parent)
    if (parent) {
      parent.children.push(node)
    } else {
      roots.push(node)
    }
  }

  return roots
}

export function categoryOptions(nodes: CategoryNode[], depth = 0): { category: Category; depth: number }[] {
  return nodes.flatMap((category) => [
    { category, depth },
    ...categoryOptions(category.children, depth + 1),
  ])
}

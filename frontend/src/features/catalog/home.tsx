import { Link } from 'react-router'
import { Container } from '../../ui/primitives'
import { EmptyState, ErrorState, LoadingState } from '../../ui/states'
import { catalogErrorMessage, fetchFeaturedProducts, useCatalogRequest } from './api'
import type { Category } from './api'
import { categoryTree, referenceLabels } from './categories'
import { ProductCard } from './product-card'

function CategoryLinks({ nodes, labels }: {
  nodes: ReturnType<typeof categoryTree>
  labels: Map<number, string>
}) {
  return (
    <ul className="category-links">
      {nodes.map((category) => (
        <li key={category.id}>
          <Link to={`/catalog?category=${encodeURIComponent(category.slug)}`}>
            <span>{labels.get(category.id) ?? category.name}</span>
          </Link>
          {category.children.length > 0 && <CategoryLinks nodes={category.children} labels={labels} />}
        </li>
      ))}
    </ul>
  )
}

function HomeCategories() {
  const { state, retry } = useCatalogRequest<Category[]>('categories/')

  return (
    <section className="storefront-section" aria-labelledby="home-categories">
      <h2 className="section-title" id="home-categories">Shop by category</h2>
      {state.status === 'loading' && <LoadingState label="Loading categories…" />}
      {state.status === 'error' && (
        <ErrorState message={catalogErrorMessage(state.error, 'Could not load categories.')} onRetry={retry} />
      )}
      {state.status === 'success' && (
        state.data.length
          ? <CategoryLinks nodes={categoryTree(state.data)} labels={referenceLabels(state.data)} />
          : <EmptyState title="No categories are available yet." />
      )}
    </section>
  )
}

function FeaturedProducts() {
  const { state, retry } = useCatalogRequest(fetchFeaturedProducts)

  return (
    <section className="storefront-section" aria-labelledby="home-featured">
      <div className="section-heading">
        <h2 className="section-title" id="home-featured">Featured products</h2>
        <Link className="text-link" to="/catalog">View all products <span aria-hidden="true">→</span></Link>
      </div>
      {state.status === 'loading' && <LoadingState label="Loading featured products…" />}
      {state.status === 'error' && (
        <ErrorState message={catalogErrorMessage(state.error, 'Could not load featured products.')} onRetry={retry} />
      )}
      {state.status === 'success' && (
        state.data.length
          ? <div className="product-grid featured-grid">
              {state.data.map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          : <EmptyState title="No products are available yet." />
      )}
    </section>
  )
}

export function HomePage() {
  return (
    <Container className="storefront-page home-page">
      <section className="store-hero" aria-labelledby="hero-title">
        <img src="/sportstore-running.webp" alt="" width="1199" height="1312" fetchPriority="high" />
        <div className="hero-copy">
          <h1 id="hero-title">TRAIN HARDER. <span>GO FURTHER.</span></h1>
          <p>Explore sports gear for training, competition and everyday movement.</p>
          <Link className="button" to="/catalog">Shop now <span aria-hidden="true">→</span></Link>
        </div>
      </section>
      <HomeCategories />
      <FeaturedProducts />
    </Container>
  )
}

export default {
    index: '/',
    map: '/map/:id',
    marketing: '/home',
    support: '/support',
    privacy: '/privacy',
    useCases: '/use-cases',
    useCase: '/use-cases/:slug',
    docs: '/docs',
    doc: '/docs/:slug',
}

export const docPath = (slug: string): string => `/docs/${slug}`

export const useCasePath = (slug: string): string => `/use-cases/${slug}`

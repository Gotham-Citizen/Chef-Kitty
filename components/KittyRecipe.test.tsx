import { createRef } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import KittyRecipe from './KittyRecipe'

describe('KittyRecipe', () => {
  it('announces a short status line instead of the whole recipe', () => {
    render(
      <KittyRecipe
        recipe={'## Tomato Soup\n\nBoil the tomatoes.'}
        photo=""
        sectionRef={createRef<HTMLElement>()}
      />,
    )

    const section = screen.getByRole('heading', { name: 'Kitty Chef Recommends:' }).closest('section')
    expect(section).not.toBeNull()
    expect(section).not.toHaveAttribute('aria-live')

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Recipe ready.')
    expect(status).not.toHaveTextContent('Tomato Soup')
    expect(status).not.toHaveTextContent('Boil the tomatoes.')
  })
})

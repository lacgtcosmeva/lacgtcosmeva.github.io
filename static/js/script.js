const API_URL = 'https://api.github.com/repos/lacgtcosmeva/documents/git/trees/main?recursive=1'
const FILE_URL = 'https://github.com/lacgtcosmeva/documents/raw/main/'
const DOCUMENTS_URL = 'https://github.com/lacgtcosmeva/documents/tree/main/documents'
const MIN_TRACT_YEAR = 2014
const CATEGORIES = ['historique', 'statuts', 'comptes', 'brochures']

const currentYear = new Date().getFullYear()

const categoryLists = {}
for (const name of CATEGORIES) {
  categoryLists[name] = document.querySelector(`.list-content.${name}`)
}

const tractsList = document.querySelector('.tractslist')
const yearsNav = document.getElementById('tracts-years')
const statusMessage = document.getElementById('file-loading')

const tractLists = new Map()
const yearButtons = new Map()
const yearCounts = new Map()

function getOrCreateYearEntry(key) {
  if (yearButtons.has(key)) return

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'year-btn'
  button.dataset.year = key
  button.disabled = true
  button.setAttribute('aria-pressed', 'false')
  button.setAttribute('aria-label', key)

  const label = document.createElement('span')
  label.className = 'year-label'
  label.textContent = key

  const count = document.createElement('span')
  count.className = 'year-count'
  count.setAttribute('aria-hidden', 'true')

  button.append(label, count)
  button.addEventListener('click', () => selectYear(key))

  yearsNav.appendChild(button)
  yearButtons.set(key, button)
  yearCounts.set(key, count)

  const list = document.createElement('ul')
  list.className = 'list-content tracts hidden'
  list.dataset.year = key
  tractsList.appendChild(list)
  tractLists.set(key, list)
}

function tractFolderYear(key) {
  const match = /^(\d{4})/.exec(key)
  return match ? Number(match[1]) : -Infinity
}

function sortYearKeys(a, b) {
  const yearA = tractFolderYear(a)
  const yearB = tractFolderYear(b)
  if (yearA !== yearB) return yearB - yearA
  return b.localeCompare(a, 'fr', { numeric: true })
}

function syncYearNav(years) {
  for (const key of years) getOrCreateYearEntry(key)

  const buttonFragment = document.createDocumentFragment()
  const listFragment = document.createDocumentFragment()
  for (const key of years) {
    buttonFragment.appendChild(yearButtons.get(key))
    listFragment.appendChild(tractLists.get(key))
  }
  yearsNav.appendChild(buttonFragment)
  tractsList.appendChild(listFragment)
}

function selectYear(year) {
  for (const [key, button] of yearButtons) {
    const isActive = key === year
    button.setAttribute('aria-pressed', String(isActive))
    button.tabIndex = isActive ? 0 : -1
  }
  for (const [key, list] of tractLists) {
    list.classList.toggle('hidden', key !== year)
  }
}

function handleYearKeydown(event) {
  const currentButton = event.target.closest('.year-btn')
  if (!currentButton || currentButton.disabled) return

  const buttons = [...yearsNav.querySelectorAll('.year-btn')]
  const currentIndex = buttons.indexOf(currentButton)
  let nextIndex

  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowRight':
      nextIndex = (currentIndex + 1) % buttons.length
      break
    case 'ArrowUp':
    case 'ArrowLeft':
      nextIndex = (currentIndex - 1 + buttons.length) % buttons.length
      break
    case 'Home':
      nextIndex = 0
      break
    case 'End':
      nextIndex = buttons.length - 1
      break
    default:
      return
  }

  event.preventDefault()
  const nextButton = buttons[nextIndex]
  nextButton.focus()
  selectYear(nextButton.dataset.year)
}

function createLinkItem(path, label) {
  const li = document.createElement('li')
  const a = document.createElement('a')

  a.target = '_blank'
  a.rel = 'noopener'
  a.href = FILE_URL + path.split('/').map(encodeURIComponent).join('/')
  a.textContent = label

  li.appendChild(a)
  return li
}

function fillList(list, entries, emptyMessage) {
  if (entries.length === 0) {
    const empty = document.createElement('li')
    empty.className = 'empty-state'
    empty.textContent = emptyMessage
    list.appendChild(empty)
    return
  }

  const fragment = document.createDocumentFragment()
  for (const entry of entries) {
    fragment.appendChild(createLinkItem(entry.path, entry.label))
  }
  list.appendChild(fragment)
}

function showError() {
  statusMessage.hidden = false
  statusMessage.classList.add('error')
  statusMessage.textContent = 'Impossible de charger les documents. '

  const link = document.createElement('a')
  link.href = DOCUMENTS_URL
  link.target = '_blank'
  link.rel = 'noopener'
  link.textContent = 'Consulter les fichiers sur GitHub'

  statusMessage.append(link, '.')

  for (const list of tractLists.values()) {
    if (list.children.length === 0) {
      fillList(list, [], 'Impossible de charger les tracts.')
    }
  }
}

async function loadDocuments() {
  statusMessage.textContent = 'Chargement des documents…'

  try {
    const response = await fetch(API_URL)
    if (!response.ok) {
      throw new Error(`Requête échouée (${response.status})`)
    }

    const data = await response.json()
    if (!Array.isArray(data.tree)) {
      throw new Error('Réponse inattendue')
    }

    const buckets = new Map()
    for (const name of CATEGORIES) buckets.set(name, [])

    const tractFolders = new Map()

    for (const entry of data.tree) {
      if (entry.type !== 'blob') continue
      const path = entry.path

      const tractMatch = /^documents\/tracts\/([^/]+)\/(.+)$/.exec(path)
      if (tractMatch) {
        const [, folder, label] = tractMatch
        if (!tractFolders.has(folder)) tractFolders.set(folder, [])
        tractFolders.get(folder).push({ path, label })
        continue
      }

      for (const name of CATEGORIES) {
        const prefix = `documents/${name}/`
        if (path.startsWith(prefix)) {
          const bucket = buckets.get(name)
          if (bucket) bucket.push({ path, label: path.slice(prefix.length) })
          break
        }
      }
    }

    const sortByLabel = (a, b) =>
      a.label.localeCompare(b.label, 'fr', { numeric: true, sensitivity: 'base' })

    for (const name of CATEGORIES) {
      const entries = buckets.get(name).sort(sortByLabel)
      fillList(categoryLists[name], entries, 'Aucun document pour le moment.')
    }

    const years = new Set()
    for (let year = currentYear; year >= MIN_TRACT_YEAR; year--) years.add(String(year))
    for (const folder of tractFolders.keys()) years.add(folder)

    const yearsDescending = [...years].sort(sortYearKeys)
    syncYearNav(yearsDescending)

    let latestYearWithTracts = null
    for (const year of yearsDescending) {
      const entries = (tractFolders.get(year) ?? []).sort(sortByLabel)
      const count = entries.length

      yearCounts.get(year).textContent = count > 0 ? String(count) : ''
      yearButtons.get(year).setAttribute(
        'aria-label',
        count === 0 ? `${year}, aucun tract` : `${year}, ${count} tract${count > 1 ? 's' : ''}`
      )

      if (count > 0 && latestYearWithTracts === null) latestYearWithTracts = year
      fillList(tractLists.get(year), entries, 'Aucun tract publié pour cette année.')
    }

    for (const button of yearButtons.values()) button.disabled = false
    selectYear(latestYearWithTracts ?? String(currentYear))
    statusMessage.hidden = true
  } catch (error) {
    console.error('Impossible de charger les documents', error)
    showError()
  }
}

const defaultYears = []
for (let year = currentYear; year >= MIN_TRACT_YEAR; year--) defaultYears.push(String(year))

syncYearNav(defaultYears)
yearsNav.addEventListener('keydown', handleYearKeydown)
selectYear(String(currentYear))
loadDocuments()

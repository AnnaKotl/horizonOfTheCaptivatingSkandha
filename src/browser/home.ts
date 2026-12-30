import { navigation } from './navigation'
import { hero } from '../features/hero/hero'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const header = document.querySelector('header')
const top = document.getElementById('top')
if (header) navigation(header, reduced)
if (top) hero(top, reduced)

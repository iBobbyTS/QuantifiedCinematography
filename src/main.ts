import { mount } from 'svelte'
import App from './App.svelte'
import { loadPack } from './data'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './style.css'

const target = document.getElementById('root')!
loadPack()
  .then((pack) => {
    target.replaceChildren()
    mount(App, { target, props: { pack } })
  })
  .catch(() => {
    target.replaceChildren()
    const message = document.createElement('p')
    message.className = 'empty'
    message.setAttribute('role', 'alert')
    message.textContent = '器材实测库暂时未能加载。'
    const retry = document.createElement('button')
    retry.className = 'button'
    retry.textContent = '重新加载'
    retry.addEventListener('click', () => location.reload())
    message.append(retry)
    target.append(message)
  })

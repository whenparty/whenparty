import './style.css'
import {createNetcode} from '@whenparty/netcode'
import {browserEnvironment} from '@whenparty/netcode/browser'
import {bindDocument} from './document.ts'
import {title} from './tictactoe.ts'

bindDocument(window, handlers => createNetcode(title, handlers, browserEnvironment()))

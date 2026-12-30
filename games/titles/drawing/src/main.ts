import './fonts/fonts.css'
import {keepOffline} from './offline.ts'
import {openPage} from './page.ts'

keepOffline(window)
openPage(window)

const reads = outcome => ({risk: 'a post lacks its text or images without a network', outcome})
const updates = outcome => ({risk: 'an old version stays or a half-stored deploy breaks a post', outcome})
const saves = outcome => ({risk: 'the blog downloads what nobody asked for', outcome})

const page = '/post/'
const changedCover = '/post/cover.webp?v=2'
const figure = '/post/figure.webp?v=1'
const otherPage = '/other/'

export const table = {
  nothing: {
    pageOnline: updates({shown: 'network'}),
    pageOffline: reads({shown: 'offline page'}),
    pageSilent: updates({shown: 'network'}),
    imageOnline: reads({shown: 'network', stored: true}),
    imageOffline: reads({shown: 'plate'}),
    opened: saves({downloads: [page, otherPage, changedCover, figure], page: 'current', image: 'current', oldFiles: 0}),
    openedImageFails: reads({downloads: [page, otherPage, changedCover], page: 'current', image: 'plate', oldFiles: 0}),
    openedPageFails: reads({downloads: [page], page: 'offline page', image: 'plate', oldFiles: 0}),
    openedSuperseded: updates({downloads: [page, otherPage, changedCover, figure], page: 'current', image: 'current', oldFiles: 0})
  },
  text: {
    pageOnline: updates({shown: 'network'}),
    pageOffline: reads({shown: 'current'}),
    pageSilent: updates({shown: 'current'}),
    imageOnline: reads({shown: 'network', stored: true}),
    imageOffline: reads({shown: 'plate'}),
    opened: saves({downloads: [changedCover, figure], page: 'current', image: 'current', oldFiles: 0}),
    openedImageFails: reads({downloads: [changedCover], page: 'current', image: 'plate', oldFiles: 0}),
    openedPageFails: {impossible: 'the page is on the device'},
    openedSuperseded: updates({downloads: [changedCover, figure], page: 'current', image: 'current', oldFiles: 0})
  },
  whole: {
    pageOnline: updates({shown: 'network'}),
    pageOffline: reads({shown: 'current'}),
    pageSilent: updates({shown: 'current'}),
    imageOnline: saves({shown: 'current', stored: true}),
    imageOffline: reads({shown: 'current'}),
    opened: saves({downloads: [], page: 'current', image: 'current', oldFiles: 0}),
    openedImageFails: {impossible: 'no image is left to download'},
    openedPageFails: {impossible: 'the page is on the device'},
    openedSuperseded: updates({downloads: [], page: 'current', image: 'current', oldFiles: 0})
  },
  earlierText: {
    pageOnline: updates({shown: 'network'}),
    pageOffline: reads({shown: 'earlier'}),
    pageSilent: updates({shown: 'earlier'}),
    imageOnline: reads({shown: 'network', stored: true}),
    imageOffline: reads({shown: 'plate'}),
    opened: updates({downloads: [page, otherPage, changedCover, figure], page: 'current', image: 'current', oldFiles: 0}),
    openedImageFails: updates({downloads: [page, otherPage, changedCover], page: 'current', image: 'plate', oldFiles: 1}),
    openedPageFails: updates({downloads: [page], page: 'earlier', image: 'plate', oldFiles: 1}),
    openedSuperseded: updates({downloads: [page, otherPage, changedCover, figure], page: 'current', image: 'current', oldFiles: 1})
  },
  earlier: {
    pageOnline: updates({shown: 'network'}),
    pageOffline: reads({shown: 'earlier'}),
    pageSilent: updates({shown: 'earlier'}),
    imageOnline: reads({shown: 'network', stored: true}),
    imageOffline: reads({shown: 'earlier'}),
    opened: updates({downloads: [otherPage, changedCover, page], page: 'current', image: 'current', oldFiles: 0}),
    openedImageFails: updates({downloads: [otherPage, changedCover], page: 'earlier', image: 'earlier', oldFiles: 5}),
    openedPageFails: updates({downloads: [otherPage, changedCover, page], page: 'earlier', image: 'earlier', oldFiles: 5}),
    openedSuperseded: updates({downloads: [otherPage, changedCover, page], page: 'current', image: 'current', oldFiles: 5})
  }
}

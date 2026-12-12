'use strict'

const topics = { call: '约个视频电话', coffee: '点杯咖啡', station: '问问怎么坐车' }

function greeting(scene, family) {
  return (family ? '妈，' : '') + '咱们今天用英语' + topics[scene] + '吧。'
}

const closing = '今天就练到这里，下次见！'

module.exports = { greeting, closing }

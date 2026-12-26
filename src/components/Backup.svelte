<script lang="ts">
  import { validate, catalog, combine } from '../library'
  import type { Video } from '../schema'
  import Source from './Source.svelte'
  let { videos, restore }: { videos: Video[]; restore: (v: Video[]) => void } = $props()
  let backup = $state.raw<Video[]>([])
  let report = $state('')
  let file: HTMLInputElement
  async function check(input?: File) {
    backup = []
    report = ''
    if (!input) return
    if (input.size > 4 * 1024 * 1024) {
      report = '文件过大，请分为小于 4 MB 的备份。'
      return
    }
    try {
      const raw = JSON.parse(await input.text())
      const records = (Array.isArray(raw) ? raw : [raw]).map(validate)
      if (
        !records.length ||
        records.some((v) => !v.devices.length || v.devices.some((d) => d.cover !== undefined))
      )
        throw Error('仅支持本机备份')
      catalog(combine([...videos, ...records]))
      backup = records
    } catch {
      report = '未能导入。请检查 JSON 格式、指标和是否存在重复批次。'
    }
  }
  function importBackup() {
    try {
      restore(backup)
      report = '已将 ' + backup.length + ' 条记录保存到本机。'
      backup = []
      file.value = ''
    } catch {
      report = '未写入，请检查是否重复及本机存储空间。'
    }
  }
</script>

<details class="backup">
  <summary>从 JSON 恢复本机记录</summary>
  <p>支持单个批次文件和「数据说明」导出的本机备份。校验成功后一次性追加，重复或无效的备份会整份拒绝。</p>
  <input
    aria-label="选择备份"
    type="file"
    bind:this={file}
    accept=".json,application/json"
    onchange={(e) => check(e.currentTarget.files?.[0])}
  />
  {#if backup.length}
    <ul>
      {#each backup as v}<li>
          <Source source={v} at={v.devices[0].measurements[0].at} />
          {v.title} · {v.devices.length} 组
        </li>{/each}
    </ul>
    <button class="button" onclick={importBackup}>导入 {backup.length} 条记录</button>
  {/if}
  {#if report}<p role="status">{report}</p>{/if}
</details>

/*
 * Product enrichment console — App Builder UI (React Spectrum).
 * Invokes the product-enrichment I/O Runtime action for a set of SKUs and
 * renders the enriched results. Operator-facing, runs inside Experience Cloud.
 */

import React, { useState, useRef, useEffect } from 'react'
import PropTypes from 'prop-types'
import {
  View,
  Flex,
  Grid,
  Heading,
  Text,
  Button,
  StatusLight,
  ProgressCircle
} from '@adobe/react-spectrum'
import Chart from 'chart.js/auto'

import allActions from '../config.json'
import actionWebInvoke from '../utils'

const ENRICH_ACTION =
  allActions['my-commerce-extension/product-enrichment'] || allActions['product-enrichment']

const SKUS = ['ACM-3030', 'HEC-2002', 'BPG-5005', 'HDP-1001', 'IPS-9009']

const MUTED = { color: 'var(--spectrum-global-color-gray-600)' }

function tier (score) {
  if (score == null) return { variant: 'neutral', label: 'pending' }
  if (score >= 85) return { variant: 'positive', label: `${score} excellent` }
  if (score >= 70) return { variant: 'notice', label: `${score} good` }
  return { variant: 'negative', label: `${score} fair` }
}

function money (price) {
  if (price == null) return '—'
  const v = typeof price === 'object' ? price.value : price
  if (v == null) return '—'
  return `$${Number(v).toFixed(2)}`
}

function Kpi (props) {
  return (
    <View backgroundColor='gray-100' borderRadius='medium' padding='size-200'>
      <Text UNSAFE_style={{ ...MUTED, fontSize: '13px' }}>{props.label}</Text>
      <View marginTop='size-50'>
        <Text UNSAFE_style={{ fontSize: '24px', fontWeight: 500 }}>{props.value}</Text>
      </View>
    </View>
  )
}

function HeaderRow () {
  return (
    <Flex direction='row' alignItems='center' gap='size-100'
      UNSAFE_style={{ padding: '8px 14px', borderBottom: '1px solid var(--spectrum-global-color-gray-300)' }}>
      <View flex={2} minWidth='size-0'><Text UNSAFE_style={{ ...MUTED, fontSize: '12px' }}>Product</Text></View>
      <View flex={1}><Text UNSAFE_style={{ ...MUTED, fontSize: '12px' }}>Price</Text></View>
      <View flex={1.4}><Text UNSAFE_style={{ ...MUTED, fontSize: '12px' }}>Sustainability</Text></View>
      <View flex={1.4}><Text UNSAFE_style={{ ...MUTED, fontSize: '12px' }}>Delivery</Text></View>
    </Flex>
  )
}

function ProductRow (props) {
  const { row } = props
  const t = tier(row.sustainabilityScore)
  return (
    <Flex direction='row' alignItems='center' gap='size-100'
      UNSAFE_style={{ padding: '10px 14px', borderBottom: '1px solid var(--spectrum-global-color-gray-200)' }}>
      <View flex={2} minWidth='size-0'>
        <Text>{row.name || row.sku}</Text>
        <View><Text UNSAFE_style={{ ...MUTED, fontSize: '12px' }}>{row.sku}</Text></View>
      </View>
      <View flex={1}><Text>{money(row.price)}</Text></View>
      <View flex={1.4}><StatusLight variant={t.variant} margin={0}>{t.label}</StatusLight></View>
      <View flex={1.4}><Text UNSAFE_style={MUTED}>{row.estimatedDelivery || '—'}</Text></View>
    </Flex>
  )
}

const Dashboard = (props) => {
  const [rows, setRows] = useState(SKUS.map((sku) => ({ sku, status: 'idle' })))
  const [running, setRunning] = useState(false)
  const [lastRun, setLastRun] = useState(null)
  const canvasRef = useRef(null)

  const enriched = rows.filter((r) => r.sustainabilityScore != null)
  const avg = enriched.length
    ? Math.round(enriched.reduce((s, r) => s + r.sustainabilityScore, 0) / enriched.length)
    : null

  useEffect(() => {
    if (!canvasRef.current || enriched.length === 0) return undefined
    const chart = new Chart(canvasRef.current, {
      type: 'bar',
      data: {
        labels: enriched.map((r) => r.sku),
        datasets: [{
          data: enriched.map((r) => r.sustainabilityScore),
          backgroundColor: '#2a78d6',
          borderRadius: 4,
          barThickness: 22
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, max: 100, grid: { color: '#e1e0d9' } },
          x: { grid: { display: false } }
        }
      }
    })
    return () => chart.destroy()
  }, [rows])

  async function runEnrichment () {
    if (!ENRICH_ACTION) return
    setRunning(true)
    const headers = {}
    if (props.ims && props.ims.token) {
      headers.authorization = `Bearer ${props.ims.token}`
    }
    const next = await Promise.all(SKUS.map(async (sku) => {
      try {
        const res = await actionWebInvoke(ENRICH_ACTION, headers, { sku }, { method: 'GET' })
        const body = res && res.body ? res.body : res
        return {
          sku,
          name: body.name,
          price: body.price,
          sustainabilityScore: body.sustainabilityScore,
          estimatedDelivery: body.estimatedDelivery,
          status: body.sustainabilityScore != null ? 'enriched' : 'error'
        }
      } catch (e) {
        console.error(`enrichment failed for ${sku}:`, e)
        return { sku, status: 'error' }
      }
    }))
    setRows(next)
    setLastRun(new Date().toLocaleTimeString())
    setRunning(false)
  }

  return (
    <View width='100%' maxWidth='size-8000'>
      <Flex direction='row' justifyContent='space-between' alignItems='end' gap='size-200'>
        <Flex direction='column' gap='size-50'>
          <Heading level={1} margin={0}>Product enrichment console</Heading>
          <Text UNSAFE_style={MUTED}>App Builder · runs on I/O Runtime</Text>
        </Flex>
        <Flex alignItems='center' gap='size-100'>
          {running && <ProgressCircle aria-label='Enriching' isIndeterminate size='S' />}
          <Button variant='accent' onPress={runEnrichment} isDisabled={running || !ENRICH_ACTION}>
            Run enrichment
          </Button>
        </Flex>
      </Flex>

      <Grid columns='repeat(3, 1fr)' gap='size-200' marginY='size-300'>
        <Kpi label='Products' value={rows.length} />
        <Kpi label='Enriched' value={enriched.length} />
        <Kpi label='Avg sustainability' value={avg == null ? '—' : avg} />
      </Grid>

      <Text UNSAFE_style={MUTED}>
        {lastRun ? `Last run ${lastRun}` : 'Not run yet — click Run enrichment'}
      </Text>

      {enriched.length > 0 && (
        <View marginTop='size-300'>
          <Text UNSAFE_style={MUTED}>Sustainability score by product</Text>
          <View UNSAFE_style={{ position: 'relative', height: '200px', marginTop: '8px' }}>
            <canvas ref={canvasRef} role='img' aria-label='Bar chart of sustainability score by product' />
          </View>
        </View>
      )}

      <View marginTop='size-300' borderWidth='thin' borderColor='gray-300' borderRadius='medium' overflow='hidden'>
        <HeaderRow />
        {rows.map((row) => <ProductRow key={row.sku} row={row} />)}
      </View>

      {!ENRICH_ACTION && (
        <View marginTop='size-200'>
          <StatusLight variant='negative'>product-enrichment action not found in config.json</StatusLight>
        </View>
      )}
    </View>
  )
}

Dashboard.propTypes = {
  runtime: PropTypes.any,
  ims: PropTypes.any
}

export default Dashboard

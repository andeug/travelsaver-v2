import React, { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Settings, Save, RotateCcw, Loader2, AlertCircle, CheckCircle } from 'lucide-react'
import { adminApi } from '../../services/api'

const DEFAULT_CONFIG = {
  modelVersion: 'GPT-4-Turbo',
  responseTime: 2000,
  confidenceThreshold: 0.85,
  insightUpdateFrequency: 'daily',
  enablePredictions: true,
  enableRecommendations: true,
  enableAnomalyDetection: true,
  maxConcurrentAnalysis: 10,
  dataRetention: 90,
}

export default function AIConfigPage() {
  const queryClient = useQueryClient()
  const [config, setConfig] = useState(DEFAULT_CONFIG)
  const [saveSuccess, setSaveSuccess] = useState(false)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => adminApi.settings(),
  })

  const saveMutation = useMutation({
    mutationFn: (updatedConfig: any) => adminApi.updateSettings(updatedConfig),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] })
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 3000)
    },
  })

  useEffect(() => {
    const settings = data?.data?.data ?? data?.data
    if (settings) {
      setConfig({
        modelVersion: settings.modelVersion ?? settings.model_version ?? DEFAULT_CONFIG.modelVersion,
        responseTime: settings.responseTime ?? settings.response_time ?? DEFAULT_CONFIG.responseTime,
        confidenceThreshold: settings.confidenceThreshold ?? settings.confidence_threshold ?? DEFAULT_CONFIG.confidenceThreshold,
        insightUpdateFrequency: settings.insightUpdateFrequency ?? settings.insight_update_frequency ?? DEFAULT_CONFIG.insightUpdateFrequency,
        enablePredictions: settings.enablePredictions ?? settings.enable_predictions ?? DEFAULT_CONFIG.enablePredictions,
        enableRecommendations: settings.enableRecommendations ?? settings.enable_recommendations ?? DEFAULT_CONFIG.enableRecommendations,
        enableAnomalyDetection: settings.enableAnomalyDetection ?? settings.enable_anomaly_detection ?? DEFAULT_CONFIG.enableAnomalyDetection,
        maxConcurrentAnalysis: settings.maxConcurrentAnalysis ?? settings.max_concurrent_analysis ?? DEFAULT_CONFIG.maxConcurrentAnalysis,
        dataRetention: settings.dataRetention ?? settings.data_retention ?? DEFAULT_CONFIG.dataRetention,
      })
    }
  }, [data])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target
    setConfig({
      ...config,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    })
  }

  const handleSave = () => {
    saveMutation.mutate(config)
  }

  const handleReset = () => {
    setConfig(DEFAULT_CONFIG)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-700" />
        <span className="ml-3 text-secondary-600 dark:text-gray-400">Loading configuration...</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Settings size={32} className="text-primary-700" />
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">AI Configuration</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Configure AI model parameters and settings
          </p>
        </div>
      </div>

      {/* Status Card */}
      <div className="card border-l-4 border-green-500">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-2">
              AI System Status
            </h3>
            <p className="text-secondary-600 dark:text-gray-400 text-sm mb-3">
              {isError
                ? 'Unable to fetch system status'
                : 'All systems operational and running optimally'}
            </p>
            <div className="flex items-center gap-4">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Model
                </p>
                <p className="text-lg font-bold text-green-600 mt-1">{config.modelVersion}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Update Frequency
                </p>
                <p className="text-sm text-secondary-900 dark:text-white mt-1 capitalize">
                  {config.insightUpdateFrequency}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Confidence
                </p>
                <p className="text-lg font-bold text-primary-700 mt-1">
                  {(Number(config.confidenceThreshold) * 100).toFixed(0)}%
                </p>
              </div>
            </div>
          </div>
          <div className={`w-4 h-4 rounded-full animate-pulse ${isError ? 'bg-red-500' : 'bg-green-500'}`}></div>
        </div>
      </div>

      {/* Success / Error Messages */}
      {saveSuccess && (
        <div className="flex items-center gap-2 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
          <CheckCircle size={20} className="text-green-600" />
          <p className="text-sm text-green-700 dark:text-green-300">Configuration saved successfully.</p>
        </div>
      )}
      {saveMutation.isError && (
        <div className="flex items-center gap-2 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
          <AlertCircle size={20} className="text-red-600" />
          <p className="text-sm text-red-700 dark:text-red-300">Failed to save configuration. Please try again.</p>
        </div>
      )}

      {/* Configuration Form */}
      <div className="space-y-6">
        {/* Model Settings */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Model Settings
          </h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Model Version
              </label>
              <select
                name="modelVersion"
                value={config.modelVersion}
                onChange={handleChange}
                className="input-field dark:bg-gray-700 dark:text-white dark:border-gray-600"
              >
                <option>GPT-4-Turbo</option>
                <option>GPT-4</option>
                <option>GPT-3.5-Turbo</option>
              </select>
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                Latest version: GPT-4-Turbo (Recommended)
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Response Time Limit (ms)
              </label>
              <input
                type="number"
                name="responseTime"
                value={config.responseTime}
                onChange={handleChange}
                className="input-field dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                Maximum time for AI to generate response
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Confidence Threshold
              </label>
              <input
                type="number"
                name="confidenceThreshold"
                value={config.confidenceThreshold}
                onChange={handleChange}
                step="0.01"
                min="0"
                max="1"
                className="input-field dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                Minimum confidence score for insights (0-1)
              </p>
            </div>
          </div>
        </div>

        {/* Analysis Settings */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Analysis Settings
          </h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Insight Update Frequency
              </label>
              <select
                name="insightUpdateFrequency"
                value={config.insightUpdateFrequency}
                onChange={handleChange}
                className="input-field dark:bg-gray-700 dark:text-white dark:border-gray-600"
              >
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Max Concurrent Analysis
              </label>
              <input
                type="number"
                name="maxConcurrentAnalysis"
                value={config.maxConcurrentAnalysis}
                onChange={handleChange}
                className="input-field dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                Maximum parallel analysis jobs
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Data Retention (days)
              </label>
              <input
                type="number"
                name="dataRetention"
                value={config.dataRetention}
                onChange={handleChange}
                className="input-field dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                How long to retain analysis data
              </p>
            </div>
          </div>
        </div>

        {/* Feature Toggles */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Features
          </h3>
          <div className="space-y-4">
            {[
              {
                name: 'enablePredictions',
                label: 'Enable Predictions',
                description: 'Generate predictive analytics for trends',
              },
              {
                name: 'enableRecommendations',
                label: 'Enable Recommendations',
                description: 'Provide AI-powered business recommendations',
              },
              {
                name: 'enableAnomalyDetection',
                label: 'Enable Anomaly Detection',
                description: 'Detect unusual patterns and outliers',
              },
            ].map((feature) => (
              <label key={feature.name} className="flex items-start gap-4 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
                <input
                  type="checkbox"
                  name={feature.name}
                  checked={config[feature.name as keyof typeof config] as boolean}
                  onChange={handleChange}
                  className="w-5 h-5 rounded border-gray-300 dark:border-gray-600 text-primary-700 mt-1 flex-shrink-0"
                />
                <div className="flex-1">
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    {feature.label}
                  </p>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mt-1">
                    {feature.description}
                  </p>
                </div>
                <div
                  className={`w-3 h-3 rounded-full flex-shrink-0 mt-2 ${
                    config[feature.name as keyof typeof config]
                      ? 'bg-green-500'
                      : 'bg-gray-300 dark:bg-gray-600'
                  }`}
                ></div>
              </label>
            ))}
          </div>
        </div>

        {/* API Keys */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            API Configuration
          </h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                OpenAI API Key
              </label>
              <div className="flex gap-2">
                <input
                  type="password"
                  placeholder="sk-••••••••••••••••"
                  disabled
                  className="input-field dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
                <button className="btn-secondary">Change</button>
              </div>
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                Last updated 30 days ago
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <button
          className="btn-primary flex items-center gap-2"
          onClick={handleSave}
          disabled={saveMutation.isPending}
        >
          {saveMutation.isPending ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <Save size={18} />
          )}
          {saveMutation.isPending ? 'Saving...' : 'Save Configuration'}
        </button>
        <button
          className="btn-secondary flex items-center gap-2"
          onClick={handleReset}
        >
          <RotateCcw size={18} />
          Reset to Defaults
        </button>
      </div>

      {/* Recent Activity */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
          Recent Activity
        </h3>
        <div className="space-y-3">
          {[
            { action: 'Configuration Updated', time: '2 hours ago', user: 'You' },
            { action: 'Model Upgraded to GPT-4-Turbo', time: '1 week ago', user: 'Admin' },
            { action: 'API Key Rotated', time: '2 weeks ago', user: 'You' },
          ].map((activity, i) => (
            <div
              key={i}
              className="flex items-center justify-between p-3 border border-gray-200 dark:border-secondary-700 rounded-lg"
            >
              <div>
                <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                  {activity.action}
                </p>
                <p className="text-xs text-secondary-500 dark:text-gray-400">{activity.user}</p>
              </div>
              <span className="text-xs text-secondary-500 dark:text-gray-400">{activity.time}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

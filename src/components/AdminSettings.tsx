import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Settings, Save, RefreshCw, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

const AdminSettings: React.FC = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<Record<string, string>>({});

  const API_URL = import.meta.env.VITE_MAIN_API;

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const authToken = localStorage.getItem('auth_token');
      const response = await fetch(`${API_URL}/api/admin/settings`, {
        headers: {
          'Authorization': `Bearer ${authToken}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setSettings(data.settings || {});
      } else {
        toast.error(t('admin.settings.fetchError', 'Erreur lors du chargement des paramètres'));
      }
    } catch (error) {
      console.error('Error fetching settings:', error);
      toast.error(t('admin.settings.fetchError', 'Erreur lors du chargement des paramètres'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleUpdateSetting = async (key: string, value: string) => {
    try {
      setSaving(true);
      const authToken = localStorage.getItem('auth_token');
      const response = await fetch(`${API_URL}/api/admin/settings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ key, value })
      });

      if (response.ok) {
        setSettings(prev => ({ ...prev, [key]: value }));
        toast.success(t('admin.settings.updateSuccess', 'Paramètre mis à jour'));
      } else {
        toast.error(t('admin.settings.updateError', 'Erreur lors de la mise à jour'));
      }
    } catch (error) {
      console.error('Error updating setting:', error);
      toast.error(t('admin.settings.updateError', 'Erreur lors de la mise à jour'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <RefreshCw className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white/5 border border-white/10 rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <Settings className="h-6 w-6 text-blue-400" />
          <h3 className="text-xl font-semibold text-white">
            {t('admin.settings.generalTitle', 'Paramètres Généraux')}
          </h3>
        </div>

        <div className="space-y-6">
          {/* Download Ad Popup Toggle */}
          <div className="flex items-center justify-between gap-4 p-4 bg-white/5 rounded-lg border border-white/5">
            <div>
              <h4 className="text-lg font-medium text-white">
                {t('admin.settings.downloadAdPopup', 'Popup de publicité (Téléchargement)')}
              </h4>
              <p className="text-sm text-gray-400">
                {t('admin.settings.downloadAdPopupDesc', 'Désactiver globalement la popup de publicité avant l\'accès aux liens de téléchargement.')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleUpdateSetting('download_ad_popup_enabled', settings['download_ad_popup_enabled'] === 'false' ? 'true' : 'false')}
                disabled={saving}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                  settings['download_ad_popup_enabled'] !== 'false' ? 'bg-green-600' : 'bg-gray-600'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    settings['download_ad_popup_enabled'] !== 'false' ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
              <span className="text-sm font-medium text-white w-12 text-center">
                {settings['download_ad_popup_enabled'] !== 'false' ? t('common.enabled', 'Activé') : t('common.disabled', 'Désactivé')}
              </span>
            </div>
          </div>

          <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-lg flex gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0" />
            <p className="text-sm text-amber-200/80">
              {t('admin.settings.warning', 'Ces paramètres affectent tous les utilisateurs de la plateforme en temps réel.')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminSettings;

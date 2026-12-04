import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CustomerAddress,
  isValidIndianMobile,
  isValidIndianPincode,
  normalizeIndianMobile,
  formatIndianAddress,
  INDIAN_STATES,
} from '@mymart/shared';
import {
  getCustomerAddresses,
  addCustomerAddress,
  updateCustomerAddress,
  deleteCustomerAddress,
  getStoreSettings,
} from '../lib/api';

interface AddressManageModalProps {
  onClose: () => void;
  onSelectAddress?: (address: CustomerAddress) => void;
  backHandlerRef?: React.MutableRefObject<(() => boolean) | null>;
}

export const AddressManageModal: React.FC<AddressManageModalProps> = ({
  onClose,
  onSelectAddress,
  backHandlerRef,
}) => {
  const queryClient = useQueryClient();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);

  React.useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (isFormOpen) {
        setIsFormOpen(false);
        setEditingAddressId(null);
        return true;
      }
      return false;
    };
    return () => {
      backHandlerRef.current = null;
    };
  }, [backHandlerRef, isFormOpen]);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [houseNumber, setHouseNumber] = useState('');
  const [street, setStreet] = useState('');
  const [area, setArea] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [state, setState] = useState('Karnataka');
  const [pincode, setPincode] = useState('560038');
  const [isDefault, setIsDefault] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const openAddForm = () => {
    setFormError(null);
    setEditingAddressId(null);
    setFullName('');
    setPhone('');
    setHouseNumber('');
    setStreet('');
    setArea('');
    setLandmark('');
    setCity('Bengaluru');
    setState('Karnataka');
    setPincode('560038');
    setIsDefault(true);
    setIsFormOpen(true);
  };

  const openEditForm = (addr: CustomerAddress) => {
    setFormError(null);
    setEditingAddressId(addr.id);
    setFullName(addr.full_name);
    setPhone(addr.phone);
    setHouseNumber(addr.house_number);
    setStreet(addr.street);
    setArea(addr.area);
    setLandmark(addr.landmark || '');
    setCity(addr.city);
    setState(addr.state);
    setPincode(addr.pincode);
    setIsDefault(addr.is_default);
    setIsFormOpen(true);
  };

  const { data: addresses, isLoading } = useQuery({
    queryKey: ['customer-addresses'],
    queryFn: getCustomerAddresses,
  });

  const { data: storeSettings } = useQuery({
    queryKey: ['store-settings'],
    queryFn: getStoreSettings,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      setFormError(null);

      if (!fullName.trim()) throw new Error('Please enter recipient full name');
      if (!isValidIndianMobile(phone)) {
        throw new Error('Please enter a valid 10-digit Indian mobile number');
      }
      if (!houseNumber.trim()) throw new Error('Please enter House/Flat number');
      if (!street.trim()) throw new Error('Please enter Street name');
      if (!area.trim()) throw new Error('Please enter Area / Locality');
      if (!isValidIndianPincode(pincode)) {
        throw new Error('Please enter a valid 6-digit PIN code');
      }

      // Check PIN code serviceability
      const isServiceable = storeSettings?.serviceable_pincodes?.includes(pincode.trim());
      if (!isServiceable) {
        throw new Error(
          `PIN code ${pincode} is currently not in our quick commerce delivery zone.`
        );
      }

      const payload = {
        full_name: fullName.trim(),
        phone: normalizeIndianMobile(phone),
        house_number: houseNumber.trim(),
        street: street.trim(),
        area: area.trim(),
        landmark: landmark.trim() || null,
        city: city.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
        is_default: isDefault,
      };

      if (editingAddressId) {
        return updateCustomerAddress(editingAddressId, payload);
      }
      return addCustomerAddress(payload);
    },
    onSuccess: (savedAddress) => {
      const wasEditing = Boolean(editingAddressId);
      queryClient.invalidateQueries({ queryKey: ['customer-addresses'] });
      setIsFormOpen(false);
      setEditingAddressId(null);
      if (!wasEditing && onSelectAddress) {
        onSelectAddress(savedAddress);
      } else if (wasEditing && savedAddress.is_default && onSelectAddress) {
        onSelectAddress(savedAddress);
      }
    },
    onError: (err: Error) => {
      setFormError(err.message || 'Failed to save address');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteCustomerAddress(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-addresses'] });
    },
  });

  return (
    <View style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardWrapper}
      >
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>
              {isFormOpen
                ? editingAddressId
                  ? 'Edit Delivery Address'
                  : 'Add New Delivery Address'
                : 'Saved Delivery Addresses'}
            </Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scroll}
          >
          {isFormOpen ? (
            <View style={styles.formContainer}>
              {formError && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{formError}</Text>
                </View>
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Recipient Name *</Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Rahul Sharma"
                  style={styles.input}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>10-Digit Mobile Number *</Text>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  maxLength={10}
                  placeholder="9876543210"
                  style={styles.input}
                />
              </View>

              <View style={styles.row}>
                <View style={[styles.fieldGroup, { flex: 1, marginRight: 8 }]}>
                  <Text style={styles.label}>House/Flat No *</Text>
                  <TextInput
                    value={houseNumber}
                    onChangeText={setHouseNumber}
                    placeholder="Apt 402, Block B"
                    style={styles.input}
                  />
                </View>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={styles.label}>6-Digit PIN Code *</Text>
                  <TextInput
                    value={pincode}
                    onChangeText={setPincode}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="560038"
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Street / Building *</Text>
                <TextInput
                  value={street}
                  onChangeText={setStreet}
                  placeholder="12th Main Road"
                  style={styles.input}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Area / Colony *</Text>
                <TextInput
                  value={area}
                  onChangeText={setArea}
                  placeholder="Indiranagar HAL 2nd Stage"
                  style={styles.input}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Landmark (Optional)</Text>
                <TextInput
                  value={landmark}
                  onChangeText={setLandmark}
                  placeholder="Near Metro Station or Police Station"
                  style={styles.input}
                />
              </View>

              <View style={styles.row}>
                <View style={[styles.fieldGroup, { flex: 1, marginRight: 8 }]}>
                  <Text style={styles.label}>City</Text>
                  <TextInput
                    value={city}
                    onChangeText={setCity}
                    placeholder="Bengaluru"
                    style={styles.input}
                  />
                </View>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={styles.label}>State</Text>
                  <TextInput
                    value={state}
                    onChangeText={setState}
                    placeholder="Karnataka"
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.checkboxRow}>
                <TouchableOpacity
                  onPress={() => setIsDefault(!isDefault)}
                  style={[styles.checkbox, isDefault && styles.checkboxChecked]}
                >
                  {isDefault && <Text style={styles.checkMark}>✓</Text>}
                </TouchableOpacity>
                <Text style={styles.checkboxLabel}>Set as Default Delivery Address</Text>
              </View>

              <View style={styles.formActions}>
                <TouchableOpacity
                  onPress={() => {
                    setIsFormOpen(false);
                    setEditingAddressId(null);
                  }}
                  style={styles.cancelBtn}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                  style={styles.saveBtn}
                >
                  {saveMutation.isPending ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.saveBtnText}>
                      {editingAddressId ? 'Update Address' : 'Save Address'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.listContainer}>
              <TouchableOpacity
                onPress={openAddForm}
                style={styles.addNewButton}
              >
                <Text style={styles.addNewButtonText}>+ Add New Address</Text>
              </TouchableOpacity>

              {isLoading ? (
                <ActivityIndicator color="#16a34a" style={{ marginTop: 20 }} />
              ) : addresses && addresses.length > 0 ? (
                addresses.map((addr) => (
                  <TouchableOpacity
                    key={addr.id}
                    activeOpacity={0.85}
                    onPress={() => {
                      if (onSelectAddress) {
                        onSelectAddress(addr);
                        onClose();
                      }
                    }}
                    style={styles.addressCard}
                  >
                    <View style={styles.addressCardHeader}>
                      <Text style={styles.cardName}>{addr.full_name}</Text>
                      {addr.is_default && (
                        <View style={styles.defaultPill}>
                          <Text style={styles.defaultPillText}>DEFAULT</Text>
                        </View>
                      )}
                    </View>

                    <Text style={styles.cardPhone}>📱 +91 {addr.phone}</Text>
                    <Text style={styles.cardFullAddress}>
                      {formatIndianAddress(addr)}
                    </Text>

                    <View style={styles.cardActions}>
                      <TouchableOpacity
                        onPress={() => openEditForm(addr)}
                        style={styles.editBtn}
                      >
                        <Text style={styles.editBtnText}>Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => deleteMutation.mutate(addr.id)}
                        style={styles.deleteBtn}
                      >
                        <Text style={styles.deleteBtnText}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                ))
              ) : (
                <View style={styles.emptyAddress}>
                  <Text style={styles.emptyAddressText}>No saved addresses found.</Text>
                </View>
              )}
            </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
    zIndex: 999,
  },
  keyboardWrapper: {
    width: '100%',
    maxHeight: '90%',
  },
  container: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '100%',
    minHeight: '60%',
    width: '100%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
  },
  closeBtn: {
    padding: 6,
  },
  closeBtnText: {
    fontSize: 18,
    color: '#64748b',
    fontWeight: 'bold',
  },
  scroll: {
    padding: 20,
    paddingBottom: 40,
  },
  formContainer: {
    gap: 12,
  },
  fieldGroup: {
    gap: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0f172a',
  },
  row: {
    flexDirection: 'row',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#16a34a',
    borderColor: '#16a34a',
  },
  checkMark: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
  },
  checkboxLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 14,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
  },
  cancelBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
  },
  saveBtn: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#16a34a',
  },
  saveBtnText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#ffffff',
  },
  errorBox: {
    backgroundColor: '#fff1f2',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fecdd3',
  },
  errorText: {
    color: '#e11d48',
    fontSize: 11,
    fontWeight: '700',
  },
  listContainer: {
    gap: 12,
  },
  addNewButton: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#16a34a',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 6,
  },
  addNewButtonText: {
    color: '#16a34a',
    fontSize: 13,
    fontWeight: '900',
  },
  addressCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 14,
  },
  addressCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  defaultPill: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  defaultPillText: {
    color: '#15803d',
    fontSize: 9,
    fontWeight: '900',
  },
  cardPhone: {
    fontSize: 11,
    color: '#64748b',
    fontFamily: 'monospace',
    marginBottom: 4,
  },
  cardFullAddress: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 16,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  editBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  editBtnText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '800',
  },
  deleteBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  deleteBtnText: {
    color: '#e11d48',
    fontSize: 11,
    fontWeight: '700',
  },
  emptyAddress: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  emptyAddressText: {
    color: '#94a3b8',
    fontSize: 13,
  },
});

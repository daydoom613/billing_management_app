import React, { useState, useEffect } from 'react';
import {
  SafeAreaView,
  StyleSheet,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Alert,
  Modal,
  ActivityIndicator,
  DeviceEventEmitter,
  ScrollView,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { MENU_ITEMS } from './src/data/MenuData';
import { BluetoothService } from './src/services/BluetoothManager';
import { generateUPIString } from './src/services/UPIGenerator';

const App = () => {
  // STATE MANAGEMENT
  const [cart, setCart] = useState({});
  const [total, setTotal] = useState(0);
  const [isPrinterConnected, setIsPrinterConnected] = useState(false);
  const [showPrinterModal, setShowPrinterModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [scannedDevices, setScannedDevices] = useState({ paired: [], found: [] });
  const [scanning, setScanning] = useState(false);

  // Initialize Bluetooth Listener on Mount
  useEffect(() => {
    const initBT = async () => {
      const hasPerms = await BluetoothService.requestPermissions();
      if (!hasPerms) {
        Alert.alert("Permission Denied", "Bluetooth permissions are required to print.");
      } else {
        await BluetoothService.enableBluetooth();
      }
    };
    initBT();

    // Listen for device discovery events from the Native Module
    const listener = DeviceEventEmitter.addListener('BluetoothManager/deviceFound', (device) => {
      console.log("Device Found event:", device);
    });

    return () => {
      listener.remove();
    };
  }, []);

  // CART LOGIC
  const addToCart = (item) => {
    setCart(prev => {
      const currentQty = prev[item.id] ? prev[item.id].qty : 0;
      const updated = { ...prev, [item.id]: { ...item, qty: currentQty + 1 } };
      recalcTotal(updated);
      return updated;
    });
  };

  const removeFromCart = (item) => {
    setCart(prev => {
      if (!prev[item.id]) return prev;
      const currentQty = prev[item.id].qty;
      let updated;
      if (currentQty <= 1) {
        updated = { ...prev };
        delete updated[item.id];
      } else {
        updated = { ...prev, [item.id]: { ...item, qty: currentQty - 1 } };
      }
      recalcTotal(updated);
      return updated;
    });
  };

  const recalcTotal = (cartData) => {
    const sum = Object.values(cartData).reduce((acc, item) => acc + (item.price * item.qty), 0);
    setTotal(sum);
  };

  // PRINTER LOGIC
  const handleScan = async () => {
    setScanning(true);
    const devices = await BluetoothService.scanForDevices();
    setScannedDevices(devices);
    setScanning(false);
  };

  const connectDevice = async (address) => {
    setScanning(true);
    const success = await BluetoothService.connectToDevice(address);
    setScanning(false);
    if (success) {
      setIsPrinterConnected(true);
      setShowPrinterModal(false);
      Alert.alert("Connected", "Printer ready.");
    }
  };

  const finalizeTransaction = async () => {
    if (!isPrinterConnected) {
      Alert.alert("No Printer", "Please connect a printer first via Settings.");
      return;
    }

    // Generate a unique Transaction ID
    const txnId = "TX-" + Date.now().toString(36).toUpperCase();

    // Convert Cart Object to Array
    const cartItems = Object.values(cart);

    // Print Receipt
    await BluetoothService.printReceipt(cartItems, total, txnId);

    // Clear State
    setCart({});
    setTotal(0);
    setShowPaymentModal(false);
    Alert.alert("Success", "Transaction Complete!");
  };

  const resetCart = () => {
    setCart({});
    setTotal(0);
    Alert.alert("Cart Cleared", "Your cart has been reset.");
  };

  // RENDER HELPERS
  const renderMenuItem = ({ item }) => (
    <View style={styles.itemRow}>
      <View style={styles.itemInfo}>
        <Text style={styles.itemName}>{item.name}</Text>
        <Text style={styles.itemPrice}>₹{item.price.toFixed(2)}</Text>
      </View>
      <View style={styles.qtyControl}>
        <TouchableOpacity 
          onPress={() => removeFromCart(item)} 
          style={styles.btnMinus}
        >
          <Text style={styles.btnText}>−</Text>
        </TouchableOpacity>
        <Text style={styles.qtyText}>{cart[item.id]?.qty || 0}</Text>
        <TouchableOpacity 
          onPress={() => addToCart(item)} 
          style={styles.btnPlus}
        >
          <Text style={styles.btnText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderDeviceItem = ({ item }) => (
    <TouchableOpacity 
      style={styles.deviceItem} 
      onPress={() => connectDevice(item.address)}
    >
      <Text style={styles.deviceName}>{item.name}</Text>
      <Text style={styles.deviceAddress}>{item.address}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>☕ POS Terminal</Text>
        <TouchableOpacity 
          onPress={() => setShowPrinterModal(true)} 
          style={styles.printerBtn}
        >
          <Text style={{
            color: isPrinterConnected ? '#2ecc71' : '#e74c3c',
            fontWeight: 'bold'
          }}>
            {isPrinterConnected ? "🖨️ Ready" : "🖨️ Connect"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* MENU LIST */}
      <FlatList
        data={MENU_ITEMS}
        keyExtractor={item => item.id}
        renderItem={renderMenuItem}
        contentContainerStyle={styles.listContent}
        numColumns={1}
      />

      {/* FOOTER */}
      <View style={styles.footer}>
        <View>
          <Text style={styles.cartLabel}>Total:</Text>
          <Text style={styles.totalText}>₹{total.toFixed(2)}</Text>
        </View>
        <View style={styles.footerButtons}>
          <TouchableOpacity
            style={[styles.clearBtn, { opacity: total === 0 ? 0.5 : 1 }]}
            disabled={total === 0}
            onPress={resetCart}
          >
            <Text style={styles.clearBtnText}>CLEAR</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.payBtn, { opacity: total === 0 ? 0.5 : 1 }]}
            disabled={total === 0}
            onPress={() => setShowPaymentModal(true)}
          >
            <Text style={styles.payBtnText}>GENERATE QR</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* PRINTER CONNECTION MODAL */}
      <Modal visible={showPrinterModal} animationType="slide" transparent={false}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Connect Printer</Text>
            <TouchableOpacity 
              onPress={() => setShowPrinterModal(false)}
              style={styles.modalCloseBtn}
            >
              <Text style={styles.modalCloseText}>✕</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.modalContent}>
            <TouchableOpacity 
              onPress={handleScan} 
              style={styles.scanBtn}
              disabled={scanning}
            >
              <Text style={styles.btnText}>
                {scanning ? "Scanning..." : "Scan Devices"}
              </Text>
            </TouchableOpacity>

            {scanning && <ActivityIndicator size="large" color="#8E44AD" style={{ marginVertical: 20 }} />}

            <Text style={styles.sectionTitle}>Paired Devices</Text>
            <FlatList
              data={scannedDevices.paired}
              keyExtractor={item => item.address}
              renderItem={renderDeviceItem}
              scrollEnabled={false}
              ListEmptyComponent={
                <Text style={styles.emptyText}>No paired devices found</Text>
              }
            />

            {scannedDevices.found.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Available Devices</Text>
                <FlatList
                  data={scannedDevices.found}
                  keyExtractor={item => item.address}
                  renderItem={renderDeviceItem}
                  scrollEnabled={false}
                />
              </>
            )}
          </View>
        </SafeAreaView>
      </Modal>

      {/* PAYMENT & RECEIPT MODAL */}
      <Modal visible={showPaymentModal} animationType="fade" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.paymentModalContent}>
            <TouchableOpacity 
              onPress={() => setShowPaymentModal(false)}
              style={styles.modalCloseBtn}
            >
              <Text style={styles.modalCloseText}>✕</Text>
            </TouchableOpacity>

            <Text style={styles.modalTitle}>Scan to Pay</Text>

            <View style={styles.qrContainer}>
              {total > 0 && (
                <QRCode
                  value={generateUPIString(total, "TX" + Date.now())}
                  size={250}
                  color="black"
                  backgroundColor="white"
                  logoBackgroundColor="white"
                />
              )}
            </View>

            <Text style={styles.amountLarge}>₹{total.toFixed(2)}</Text>

            {/* Cart Summary */}
            <ScrollView style={styles.cartSummary} nestedScrollEnabled={true}>
              {Object.values(cart).map((item) => (
                <View key={item.id} style={styles.summaryRow}>
                  <Text style={styles.summaryItem}>{item.name} x {item.qty}</Text>
                  <Text style={styles.summaryPrice}>₹{(item.price * item.qty).toFixed(2)}</Text>
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity 
              onPress={finalizeTransaction} 
              style={styles.printReceiptBtn}
            >
              <Text style={styles.btnText}>Payment Received - Print Receipt</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              onPress={() => setShowPaymentModal(false)} 
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelBtnText}>Cancel Transaction</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  header: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#EEE',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  printerBtn: {
    padding: 10,
    borderWidth: 2,
    borderColor: '#EEE',
    borderRadius: 8,
    backgroundColor: '#F9F9F9',
  },
  listContent: {
    padding: 16,
    paddingBottom: 120,
  },
  itemRow: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    padding: 16,
    marginBottom: 12,
    borderRadius: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 2,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#34495E',
  },
  itemPrice: {
    color: '#7F8C8D',
    marginTop: 4,
    fontSize: 14,
  },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECF0F1',
    borderRadius: 20,
    paddingHorizontal: 8,
  },
  btnMinus: {
    padding: 8,
    paddingHorizontal: 12,
  },
  btnPlus: {
    padding: 8,
    paddingHorizontal: 12,
  },
  btnText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 16,
  },
  qtyText: {
    fontSize: 16,
    fontWeight: 'bold',
    minWidth: 30,
    textAlign: 'center',
    color: '#2C3E50',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    backgroundColor: '#FFF',
    padding: 16,
    borderTopWidth: 2,
    borderTopColor: '#EEE',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 5,
  },
  cartLabel: {
    fontSize: 12,
    color: '#7F8C8D',
    marginBottom: 4,
  },
  totalText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  footerButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  clearBtn: {
    backgroundColor: '#E74C3C',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    minWidth: 80,
    alignItems: 'center',
  },
  clearBtnText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  payBtn: {
    backgroundColor: '#3498DB',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    minWidth: 120,
    alignItems: 'center',
  },
  payBtnText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  modalHeader: {
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#EEE',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  modalCloseBtn: {
    padding: 10,
  },
  modalCloseText: {
    fontSize: 28,
    color: '#7F8C8D',
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  scanBtn: {
    backgroundColor: '#8E44AD',
    padding: 14,
    borderRadius: 8,
    marginBottom: 20,
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginTop: 20,
    marginBottom: 12,
  },
  deviceItem: {
    padding: 15,
    borderBottomWidth: 1,
    borderColor: '#EEE',
    backgroundColor: '#F9F9F9',
    marginBottom: 8,
    borderRadius: 6,
  },
  deviceName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  deviceAddress: {
    color: '#95A5A6',
    fontSize: 12,
    marginTop: 4,
  },
  emptyText: {
    textAlign: 'center',
    color: '#7F8C8D',
    marginVertical: 20,
    fontSize: 14,
  },
  paymentModalContent: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    margin: 20,
    borderRadius: 12,
    padding: 20,
    justifyContent: 'flex-start',
  },
  qrContainer: {
    padding: 20,
    backgroundColor: '#F9F9F9',
    elevation: 2,
    borderRadius: 10,
    alignItems: 'center',
    marginVertical: 20,
  },
  amountLarge: {
    fontSize: 36,
    fontWeight: 'bold',
    marginVertical: 20,
    color: '#27AE60',
    textAlign: 'center',
  },
  cartSummary: {
    maxHeight: 150,
    backgroundColor: '#ECF0F1',
    borderRadius: 8,
    padding: 12,
    marginVertical: 15,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#BDC3C7',
  },
  summaryItem: {
    flex: 1,
    color: '#2C3E50',
    fontSize: 13,
  },
  summaryPrice: {
    fontWeight: 'bold',
    color: '#2C3E50',
    fontSize: 13,
  },
  printReceiptBtn: {
    backgroundColor: '#27AE60',
    width: '100%',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 12,
  },
  cancelBtn: {
    backgroundColor: '#ECF0F1',
    width: '100%',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E74C3C',
  },
  cancelBtnText: {
    color: '#E74C3C',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default App;

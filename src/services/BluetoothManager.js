import { BluetoothManager, BluetoothEscposPrinter } from '@vardrz/react-native-bluetooth-escpos-printer';
import { PermissionsAndroid, Platform, Alert } from 'react-native';

export const BluetoothService = {
  /**
   * Requests the appropriate permissions based on Android Version.
   * Handles the dichotomy between Android 12+ and Legacy.
   */
  async requestPermissions() {
    if (Platform.OS !== 'android') return true;

    if (Platform.Version >= 31) {
      // Android 12+ Logic
      try {
        const result = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ]);
        return (
          result['android.permission.BLUETOOTH_SCAN'] === PermissionsAndroid.RESULTS.GRANTED &&
          result['android.permission.BLUETOOTH_CONNECT'] === PermissionsAndroid.RESULTS.GRANTED
        );
      } catch (err) {
        console.warn(err);
        return false;
      }
    } else {
      // Legacy Logic (Android 11 and below)
      try {
        const result = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.BLUETOOTH,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADMIN,
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        ]);
        return result['android.permission.BLUETOOTH'] === PermissionsAndroid.RESULTS.GRANTED;
      } catch (err) {
        console.warn(err);
        return false;
      }
    }
  },

  async enableBluetooth() {
    try {
      const isEnabled = await BluetoothManager.isBluetoothEnabled();
      if (!isEnabled) {
        return await BluetoothManager.enableBluetooth();
      }
      return true;
    } catch (error) {
      console.error("Bluetooth Enable Error:", error);
      return false;
    }
  },

  async scanForDevices() {
    try {
      const result = await BluetoothManager.scanDevices();
      const parsed = JSON.parse(result);
      return parsed;
    } catch (error) {
      console.error("Scan Error:", error);
      return { found: [], paired: [] };
    }
  },

  async connectToDevice(address) {
    try {
      await BluetoothManager.connect(address);
      return true;
    } catch (error) {
      Alert.alert("Connection Failed", "Could not connect to printer. Is it on?");
      console.error("Connect Error:", error);
      return false;
    }
  },

  /**
   * Generates the ESC/POS commands for the receipt.
   * Uses printColumn to handle alignment of Price and Qty.
   */
  async printReceipt(items, total, transactionId) {
    try {
      // 1. Header
      await BluetoothEscposPrinter.printerAlign(BluetoothEscposPrinter.ALIGN.CENTER);
      await BluetoothEscposPrinter.printText("OFFLINE POS TERMINAL\n", {
        encoding: 'GBK',
        codepage: 0,
        widthtimes: 1,
        heigthtimes: 1,
        fonttype: 1
      });
      await BluetoothEscposPrinter.printText("--------------------------------\n", {});

      // 2. Metadata
      await BluetoothEscposPrinter.printerAlign(BluetoothEscposPrinter.ALIGN.LEFT);
      await BluetoothEscposPrinter.printText(`Date: ${new Date().toLocaleString()}\n`, {});
      await BluetoothEscposPrinter.printText(`Txn ID: ${transactionId}\n`, {});
      await BluetoothEscposPrinter.printText("--------------------------------\n", {});

      // 3. Items (Columnar Layout)
      const columnWidths = [16, 6, 10];
      const columnAligns = [
        BluetoothEscposPrinter.ALIGN.LEFT,
        BluetoothEscposPrinter.ALIGN.CENTER,
        BluetoothEscposPrinter.ALIGN.RIGHT,
      ];

      await BluetoothEscposPrinter.printColumn(
        columnWidths,
        columnAligns,
        ["Item", "Qty", "Price"],
        {}
      );

      for (const item of items) {
        await BluetoothEscposPrinter.printColumn(
          columnWidths,
          columnAligns,
          [
            item.name.substring(0, 14),
            item.qty.toString(),
            "₹" + (item.price * item.qty).toFixed(2),
          ],
          {}
        );
      }

      // 4. Footer
      await BluetoothEscposPrinter.printText("\n--------------------------------\n", {});
      await BluetoothEscposPrinter.printerAlign(BluetoothEscposPrinter.ALIGN.RIGHT);
      await BluetoothEscposPrinter.printText(`TOTAL: INR ${total.toFixed(2)}\n`, {
        widthtimes: 1,
        heigthtimes: 1,
      });
      await BluetoothEscposPrinter.printText("--------------------------------\n\n\n", {});

      // 5. Cut Paper
      try {
        await BluetoothEscposPrinter.cut();
      } catch (e) {
        // Some printers don't support auto-cut
        console.warn("Auto-cut not supported");
      }
    } catch (e) {
      Alert.alert("Print Error", e.message);
      console.error("Print Error:", e);
    }
  }
};

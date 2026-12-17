export interface IShopKey {
  shop_key: string;
  shop_title?: string;
  branch_key: string;
  branch_title?: string;
  branch_id?: number;
  device_title?: string;
  device_key?: string;
}

export interface IPriceCheckerSlide {
  id: number;
  portrait_id?: number;
  image_base64: string;
  portrait_image_base64?: string;
  title: string;
  subtitle: string;
  is_active: boolean;
}

export interface IPriceCheckerConfig {
  slide_duration: number;
  item_info_duration: number;
  theme?: 'light' | 'dark';
  display_type?: 'portrait' | 'landscape';
  display_mode?: 'auto' | 'portrait' | 'landscape';
  slides: IPriceCheckerSlide[];
}

export interface IPriceCheckerItem {
  id: number;
  item_name: string;
  item_code: string;
  brand_name?: string;
  sign: string;
  unit_title: string;
  stock: number;
  price: number;
  regular_price?: number;
  has_discount?: boolean;
  is_discount_code?: boolean;
  discount_amount?: number;
  discount_percent?: number;
  promotion_title?: string;
  decimal_place?: number;
  tax_text?: string;
  category_name?: string;
  item_desc?: string;
  image_base64?: string;
  stock_status_label?: string;
}

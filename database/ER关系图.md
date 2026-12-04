# ER 关系图

```mermaid
erDiagram
    ferry_user ||--o{ booking_order : "buyer_id"
    sailing ||--o{ booking_order : "sailing_id"
    ferry_user ||--o{ booking_order : "seller_id"
    ferry_user ||--o{ ferry_session : "user_id"
    ferry_route ||--o{ sailing : "route_id"
    vessel ||--o{ sailing : "vessel_id"
    ferry_user ||--o{ sailing_seat : "held_by"
    booking_order ||--o{ sailing_seat : "order_id"
    sailing ||--o{ sailing_seat : "sailing_id"
    booking_order ||--o{ sailing_seat : "sailing_id"
    sailing ||--o{ sailing_seat : "vessel_id"
    vessel_seat ||--o{ sailing_seat : "vessel_id"
    vessel_seat ||--o{ sailing_seat : "vessel_seat_id"
    booking_order ||--o{ ticket : "order_id"
    booking_order ||--o{ ticket : "sailing_id"
    sailing_seat ||--o{ ticket : "sailing_id"
    sailing_seat ||--o{ ticket : "sailing_seat_id"
    ticket ||--o{ ticket_change : "new_ticket_id"
    ticket ||--o{ ticket_change : "old_ticket_id"
    ferry_user ||--o{ ticket_change : "operator_id"
    ferry_user ||--o{ ticket_checkin : "inspector_id"
    ticket ||--o{ ticket_checkin : "ticket_id"
    ferry_user ||--o{ ticket_refund : "operator_id"
    ticket ||--o{ ticket_refund : "ticket_id"
    booking_order ||--o{ user_notice : "order_id"
    ferry_user ||--o{ user_notice : "user_id"
    vessel ||--o{ vessel_seat : "vessel_id"
```

复合外键中的各列在图中分别标注，完整键定义见数据字典。实体采用独立主键，订单与票一对多，班次与座位一对多。座位和身份证的有效票唯一性通过生成列与唯一索引实现。用户、航线、船舶和班次保留历史关联，删除按逻辑删除及业务前置校验处理。
